import { Injectable, OnModuleInit } from '@nestjs/common';
import { GrammyError } from 'grammy';
import { RabbitMQService } from '../../infrastructure/rabbitmq/rabbitmq.service.js';
import { MetricsService } from '../../infrastructure/metrics/metrics.service.js';
import { GROUP_POSTS_QUEUE, GroupPostJob } from '../../infrastructure/telegram/groupPost.job.js';
import { TelegramBot } from '../../telegram/telegram.bot.js';
import { endedPostText, groupPostText, isLive } from '../../telegram/group-post.text.js';
import { db } from '../../prisma/db.js';

@Injectable()
export class GroupPostWorker implements OnModuleInit {
    constructor(
        private readonly rabbitMQ: RabbitMQService,
        private readonly metrics: MetricsService,
        private readonly telegramBot: TelegramBot,
    ) {}

    async onModuleInit() {
        await this.rabbitMQ.consume(GROUP_POSTS_QUEUE, (job: GroupPostJob) => this.sync(job), { prefetch: 1 });
    }

    async sync({ adId }: GroupPostJob) {
        if (!this.telegramBot.hasGroup) return;

        const timer = this.metrics.start('GroupPostWorker.sync');
        try {
            const ad = await db.orm.public.Ads
                .include('vehicle', (v) => v.select('brand', 'model', 'color'))
                .where({ id: BigInt(adId) })
                .first();
            if (!ad) return;

            const live = isLive(ad);

            if (ad.groupMessageId == null) {
                if (!live) return;
                const messageId = await this.telegramBot.postToGroup(adId, groupPostText(ad));
                await db.orm.public.Ads.where({ id: ad.id }).update({ groupMessageId: messageId });
                return;
            }

            const text = live ? groupPostText(ad) : endedPostText(ad);
            await this.telegramBot.editGroupPost(ad.groupMessageId, adId, text, { ended: !live });
        } catch (err) {
            const problem = setupProblem(err);
            if (problem) {
                console.warn(`Group post of ad ${adId} skipped: ${problem}`);
                return;
            }
            throw err;
        } finally {
            timer.end();
        }
    }
}

function setupProblem(err: unknown): string | null {
    if (!(err instanceof GrammyError)) return null;
    const newId = err.parameters?.migrate_to_chat_id;
    if (newId) return `the group became a supergroup. Set TELEGRAM_GROUP_CHAT_ID=${newId} and restart the bot.`;
    if (err.error_code === 403) return `the bot can't post in the group (${err.description}). Add it to the group as an admin.`;
    if (/chat not found/i.test(err.description)) return 'TELEGRAM_GROUP_CHAT_ID is wrong (chat not found).';
    if (/message to edit not found|message can't be edited/i.test(err.description)) return 'its message was deleted from the group.';
    return null;
}