import { Temporal } from 'temporal-polyfill';
import { GrammyError } from 'grammy';
import { fakeMetrics, fakeRabbit, queryChain } from '../../../test/support/fakes.js';
import { db } from '../../prisma/db.js';
import { GroupPostWorker } from './group-post.service.js';

vi.mock('../../prisma/db.js', () => ({ db: {} })); // each test sets db.orm

const inDays = (days: number) => Temporal.Now.instant().add({ hours: 24 * days });
const ad = (extra: Record<string, unknown> = {}) => ({
    id: 42n, type: 'DRIVER', status: 'ACTIVE', fromLocation: 'Toshkent', toLocation: 'Samarqand',
    departureTime: inDays(2), arrivalTime: inDays(2).add({ hours: 4 }), seats: 3, price: 150000,
    luggageAllowed: true, description: '', deletedAt: null, groupMessageId: null,
    vehicle: { brand: 'Chevrolet', model: 'Cobalt', color: 'oq' }, ...extra,
});

function setup({ row = ad() as unknown, hasGroup = true } = {}) {
    const ads = queryChain({ first: row });
    (db as any).orm = { public: { Ads: ads } };
    const bot = {
        hasGroup,
        postToGroup: vi.fn(async (_adId: string, _text: string) => 777),
        editGroupPost: vi.fn(async (_messageId: number, _adId: string, _text: string, _options?: { ended?: boolean }) => {}),
    };
    const worker = new GroupPostWorker(fakeRabbit() as any, fakeMetrics() as any, bot as any);
    return { worker, bot, ads };
}
const telegramError = (error_code: number, description: string, parameters = {}) =>
    new GrammyError('Call failed', { ok: false, error_code, description, parameters }, 'sendMessage', {});

describe('GroupPostWorker', () => {
    afterEach(() => vi.restoreAllMocks()); // console spies start empty in each test

    it('takes group_posts one at a time (group limits, and an ad\'s jobs stay in order)', async () => {
        const rabbit = fakeRabbit();
        await new GroupPostWorker(rabbit as any, fakeMetrics() as any, {} as any).onModuleInit();
        expect(rabbit.consume).toHaveBeenCalledWith('group_posts', expect.any(Function), { prefetch: 1 });
    });

    it('posts a new ad and saves the message id, for edits later', async () => {
        const { worker, bot, ads } = setup();
        await worker.sync({ adId: '42' });

        expect(bot.postToGroup).toHaveBeenCalledWith('42', expect.stringContaining('<b>Toshkent → Samarqand</b>'));
        expect(ads.where).toHaveBeenCalledWith({ id: 42n });
        expect(ads.update).toHaveBeenCalledWith({ groupMessageId: 777 });
        expect(bot.editGroupPost).not.toHaveBeenCalled();
    });

    it('edits the post of an ad that changed (price, seats, note), keeping the button', async () => {
        const { worker, bot } = setup({ row: ad({ groupMessageId: 555, price: 120000 }) });
        await worker.sync({ adId: '42' });

        expect(bot.postToGroup).not.toHaveBeenCalled();
        expect(bot.editGroupPost).toHaveBeenCalledWith(555, '42', expect.stringContaining('💰 120\u00A0000 so‘m'), { ended: false });
    });

    it('marks the post of a cancelled ad, without the button', async () => {
        const { worker, bot } = setup({ row: ad({ groupMessageId: 555, status: 'CANCELLED' }) });
        await worker.sync({ adId: '42' });
        expect(bot.editGroupPost).toHaveBeenCalledWith(555, '42', expect.stringMatching(/^❌ <b>Bekor qilindi<\/b>\n\n🚗/), { ended: true });
    });

    it('marks the post of an expired ad', async () => {
        const { worker, bot } = setup({ row: ad({ groupMessageId: 555, status: 'EXPIRED', departureTime: inDays(-1) }) });
        await worker.sync({ adId: '42' });
        expect(bot.editGroupPost).toHaveBeenCalledWith(555, '42', expect.stringMatching(/^⏰ <b>Muddati o‘tdi<\/b>/), { ended: true });
    });

    it.each([
        ['cancelled before it was posted', ad({ status: 'CANCELLED' })],
        ['departed before it was posted', ad({ departureTime: inDays(-1) })],
        ['deleted from the database', null],
    ])('posts nothing for an ad %s', async (_, row) => {
        const { worker, bot } = setup({ row });
        await worker.sync({ adId: '42' });
        expect(bot.postToGroup).not.toHaveBeenCalled();
        expect(bot.editGroupPost).not.toHaveBeenCalled();
    });

    it("does nothing without a group (TELEGRAM_GROUP_CHAT_ID), not even read the database", async () => {
        const { worker, bot, ads } = setup({ hasGroup: false });
        await worker.sync({ adId: '42' });
        expect(ads.first).not.toHaveBeenCalled();
        expect(bot.postToGroup).not.toHaveBeenCalled();
    });

    it.each([
        ['the bot was removed from the group', telegramError(403, 'Forbidden: bot is not a member of the supergroup chat'), 'Add it to the group as an admin'],
        ['the group id is wrong', telegramError(400, 'Bad Request: chat not found'), 'TELEGRAM_GROUP_CHAT_ID is wrong'],
        ['the group became a supergroup', telegramError(400, 'Bad Request: group chat was upgraded to a supergroup chat', { migrate_to_chat_id: -1009876543210 }), 'TELEGRAM_GROUP_CHAT_ID=-1009876543210'],
    ])('says what to fix when %s, and moves on', async (_, error, hint) => {
        const { worker, bot } = setup();
        bot.postToGroup.mockRejectedValue(error);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        await expect(worker.sync({ adId: '42' })).resolves.toBeUndefined();
        expect(warn.mock.calls[0][0]).toContain(hint);
    });

    it('moves on when an admin deleted the post', async () => {
        const { worker, bot } = setup({ row: ad({ groupMessageId: 555 }) });
        bot.editGroupPost.mockRejectedValue(telegramError(400, 'Bad Request: message to edit not found'));
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        await expect(worker.sync({ adId: '42' })).resolves.toBeUndefined();
    });

    it('passes other errors on (RabbitMQ logs them and drops the job)', async () => {
        const { worker, bot, ads } = setup();
        bot.postToGroup.mockRejectedValue(telegramError(500, 'Internal Server Error'));
        await expect(worker.sync({ adId: '42' })).rejects.toThrow();
        expect(ads.update).not.toHaveBeenCalled();
    });
});
