import { Bot } from 'grammy';
import { retryWhenRateLimited } from './telegram.bot.js';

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