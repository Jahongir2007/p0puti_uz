import { Bot } from 'grammy';
import { retryWhenRateLimited, TelegramBot } from './telegram.bot.js';

function botWithTelegram(answers: unknown[]) {
    const bot = new Bot('123456789:TEST', { botInfo: { id: 1, is_bot: true, first_name: 'Test', username: 'test_bot' } as any });
    const calls: string[] = [];
    bot.api.config.use(async (_prev, method) => {
        calls.push(method);
        return (answers.shift() ?? { ok: true, result: { message_id: 1 } }) as any;
    });
    return { bot: retryWhenRateLimited(bot), calls };
}
const tooMany = (seconds: number) => ({
    ok: false, error_code: 429, description: `Too Many Requests: retry after ${seconds}`, parameters: { retry_after: seconds },
});

describe('retryWhenRateLimited', () => {
    it('waits and sends again when Telegram says "too many requests"', async () => {
        const { bot, calls } = botWithTelegram([tooMany(1)]);
        await expect(bot.api.sendMessage(42, 'hi')).resolves.toMatchObject({ message_id: 1 });
        expect(calls).toEqual(['sendMessage', 'sendMessage']);
    });

    it("doesn't wait out a long ban (over 60 s): it fails like before, and the queue moves on", async () => {
        const { bot, calls } = botWithTelegram([tooMany(3600)]);
        await expect(bot.api.sendMessage(42, 'hi')).rejects.toMatchObject({ error_code: 429 });
        expect(calls).toHaveLength(1);
    });

    it("doesn't retry other errors (e.g. the user blocked the bot)", async () => {
        const { bot, calls } = botWithTelegram([{ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }]);
        await expect(bot.api.sendMessage(42, 'hi')).rejects.toMatchObject({ error_code: 403 });
        expect(calls).toHaveLength(1);
    });
});

// ---------- the ads group ----------

const GROUP = { TELEGRAM_GROUP_CHAT_ID: '-1001234567890', MINI_APP_LINK: 'https://t.me/p0puti_uz_bot/app' };

// A TelegramBot whose Telegram is fake: records each call (method + payload) and answers `answers` in turn
function groupBot(env: Record<string, string> = GROUP, answers: unknown[] = []) {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const values: Record<string, string> = { TELEGRAM_BOT_TOKEN: '123456789:TEST', MINI_APP_URL: 'https://p0puti.uz', ...env };
    const telegramBot = new TelegramBot({ get: (key: string) => values[key] } as any);
    const bot: Bot = (telegramBot as any).bot;
    const calls: { method: string; payload: any }[] = [];
    bot.api.config.use(async (_prev, method, payload) => {
        calls.push({ method, payload });
        return (answers.shift() ?? { ok: true, result: { message_id: 321 } }) as any;
    });
    return { telegramBot, bot, calls };
}

describe('TelegramBot: the ads group', () => {
    afterEach(() => vi.restoreAllMocks());

    it('has a group only when TELEGRAM_GROUP_CHAT_ID is set', () => {
        expect(groupBot().telegramBot.hasGroup).toBe(true);
        expect(groupBot({}).telegramBot.hasGroup).toBe(false);
        expect(groupBot({ TELEGRAM_GROUP_CHAT_ID: '' }).telegramBot.hasGroup).toBe(false);
    });

    it('posts to the group with a button that opens the ad in the mini app, and returns the message id', async () => {
        const { telegramBot, calls } = groupBot();
        await expect(telegramBot.postToGroup('42', '<b>Toshkent → Samarqand</b>')).resolves.toBe(321);

        expect(calls).toHaveLength(1);
        expect(calls[0].method).toBe('sendMessage');
        expect(calls[0].payload).toMatchObject({
            chat_id: '-1001234567890',
            text: '<b>Toshkent → Samarqand</b>',
            parse_mode: 'HTML',
            reply_markup: { inline_keyboard: [[{ text: '📞 Bog‘lanish', url: 'https://t.me/p0puti_uz_bot/app?startapp=ad_42' }]] },
        });
    });

    it('edits a live ad keeping its button, and an ended one without it', async () => {
        const { telegramBot, calls } = groupBot(GROUP, [{ ok: true, result: true }, { ok: true, result: true }]);
        await telegramBot.editGroupPost(555, '42', 'new text');
        await telegramBot.editGroupPost(555, '42', 'ended text', { ended: true });

        expect(calls.map((c) => c.method)).toEqual(['editMessageText', 'editMessageText']);
        expect(calls[0].payload).toMatchObject({ chat_id: '-1001234567890', message_id: 555, text: 'new text', parse_mode: 'HTML' });
        expect(calls[0].payload.reply_markup.inline_keyboard[0][0].url).toBe('https://t.me/p0puti_uz_bot/app?startapp=ad_42');
        expect(calls[1].payload).toMatchObject({ message_id: 555, text: 'ended text' });
        expect(calls[1].payload).not.toHaveProperty('reply_markup'); // no reply_markup: Telegram removes the button
    });

    it('an edit that changes nothing is fine; other errors are not', async () => {
        const notModified = { ok: false, error_code: 400, description: 'Bad Request: message is not modified: specified new message content and reply markup are exactly the same' };
        const notFound = { ok: false, error_code: 400, description: 'Bad Request: message to edit not found' };
        const { telegramBot } = groupBot(GROUP, [notModified, notFound]);

        await expect(telegramBot.editGroupPost(555, '42', 'same')).resolves.toBeUndefined();
        await expect(telegramBot.editGroupPost(555, '42', 'same')).rejects.toMatchObject({ error_code: 400 });
    });

    it("prints a group's id when the bot is added there (for TELEGRAM_GROUP_CHAT_ID)", async () => {
        const { bot } = groupBot();
        bot.botInfo = { id: 1, is_bot: true, first_name: 'P0Puti', username: 'p0puti_uz_bot' } as any;
        const user = { id: 7, is_bot: false, first_name: 'Admin' };
        await bot.handleUpdate({
            update_id: 1,
            my_chat_member: {
                chat: { id: -1001234567890, type: 'supergroup', title: 'P0Puti e’lonlar' },
                from: user,
                date: 1765180800,
                old_chat_member: { status: 'left', user: bot.botInfo },
                new_chat_member: { status: 'administrator', user: bot.botInfo } as any,
            },
        } as any);

        expect(console.log).toHaveBeenCalledWith(
            'Bot is "administrator" in "P0Puti e’lonlar". Its TELEGRAM_GROUP_CHAT_ID: -1001234567890',
        );
    });
});
