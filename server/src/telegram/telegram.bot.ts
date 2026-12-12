import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Bot, InlineKeyboard, GrammyError } from 'grammy';
import { TelegramEventJob } from '../infrastructure/telegram/telegramEvent.interface';
import { escapeHtml, formatDate } from '../utils/helpers.js';
import { autoRetry } from '@grammyjs/auto-retry';

type AdDuplicateData = Extract<TelegramEventJob, { type: 'AD_DUPLICATE' }>['data'];
type AdCreatedData = Extract<TelegramEventJob, { type: 'AD_CREATED' }>['data'];
type AdTooCloseData = Extract<TelegramEventJob, { type: 'AD_TOO_CLOSE' }>['data'];
type AdInPastData = Extract<TelegramEventJob, {type: 'AD_IN_PAST'}>['data'];

export function retryWhenRateLimited(bot: Bot): Bot {
  bot.api.config.use(autoRetry({ maxRetryAttempts: 3, maxDelaySeconds: 60 }));
  return bot;
}
@Injectable()
export class TelegramBot implements OnModuleInit {
  private readonly bot: Bot;
  private readonly miniAppUrl: string;

  private readonly groupChatId?: string;
  private readonly miniAppLink?: string;

  constructor(
    private readonly configService: ConfigService,
  ) {
    console.log('🤖 TelegramBot provider created');
    const token = this.configService.get<string>('TELEGRAM_BOT_TOKEN');
    const miniAppUrl = this.configService.get<string>('MINI_APP_URL');
  
    if (!token) {
      throw new Error('TELEGRAM_BOT_TOKEN is not defined');
    }

    if (!miniAppUrl) {
        throw new Error('MINI_APP_URL is not defined');
    }

    this.bot = retryWhenRateLimited(new Bot(token));

    this.miniAppUrl = miniAppUrl;
    this.registerHandlers(miniAppUrl);

    this.groupChatId = this.configService.get<string>('TELEGRAM_GROUP_CHAT_ID') || undefined;
    this.miniAppLink = this.configService.get<string>('MINI_APP_LINK') || undefined
  }

  private registerHandlers(miniAppUrl: string): void {
    this.bot.command('start', async (ctx) => {
        const keyboard = new InlineKeyboard()
        .webApp(
          '🚗 Open P0Puti.uz',
          miniAppUrl,
        );

      await ctx.reply(
        `🚗 P0Puti.uzga xush kelibsiz

Uzoq masofalarga ketish uchun odamlarni birlashtiramiz

Siz:
• Haydovchilarni topasiz yoki haydovchilar sizni topishadi
• E'lonlar yaratasiz
• Boshqa insonlar bilan sayohat qilasiz

Olg'a! 🚀`,
        {
          reply_markup: keyboard,
        },
      );
    });

    this.bot.on('my_chat_member', (ctx) => {
      const { chat, new_chat_member } = ctx.myChatMember;
      if (chat.type === 'private') return;
      console.log(`Bot is "${new_chat_member.status}" in "${chat.title}". Its TELEGRAM_GROUP_CHAT_ID: ${chat.id}`);
    });

    this.bot.command('help', async (ctx) => {
      await ctx.reply(
        `🤝 P0Puti.uz yordam

/start - Botni boshlash
/help - Yordam ko'rsatish`,
      );
    });
  }

  async sendWelcomeMessage(telegramId: string) {
    await this.bot.api.sendMessage(
      telegramId,
      '🎉 P0Puti.uzga xush kelibsiz!',
    );

    console.log('✅ Welcome message sent!');
  }

  async sendAdDuplicateMessage(telegramId: string, data: AdDuplicateData) {
    const text =
    `⚠️ <b>E'lon joylanmadi</b>

    Sizda shu vaqtga allaqachon e'lon mavjud.

    📍 ${escapeHtml(data.from)} → ${escapeHtml(data.to)}
    🗓 ${formatDate(data.date)}, ${data.time} – ${data.arrivalTime}

    Iltimos, boshqa vaqtni tanlang yoki avvalgi e'loningizni tahrirlang.`;

      await this.bot.api.sendMessage(telegramId, text, {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard().webApp('🚗 P0Puti.uz ni ochish', this.miniAppUrl),
      });
    }

    async sendAdCreatedMessage(telegramId: string, data: AdCreatedData) {
      const text =
    `✅ <b>E'loningiz joylandi!</b>

    📍 ${escapeHtml(data.from)} → ${escapeHtml(data.to)}
    🗓 ${formatDate(data.date)}, ${data.time}

    Yo'lovchilar sizga tez orada murojaat qilishadi 🚀`;

      await this.bot.api.sendMessage(telegramId, text, {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard().webApp("🚗 P0Puti.uz ni ochish", this.miniAppUrl),
      });
    }

    async sendAdTooCloseMessage(telegramId: string, data: AdTooCloseData){
      const text = `⚠️ <b>E'lon joylanmadi</b>
      Sizning oldingi joylashtirgan e'loningizga hali 1 soat bo'lmadi! Iltimos keyinroq urunib ko'ring
      `

      await this.bot.api.sendMessage(telegramId, text, {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard().webApp('🚗 P0Puti.uz ni ochish', this.miniAppUrl),
      });
    }

    async sendAdInPastMessage(telegramId: string, data: AdInPastData){
      const text = `⚠️ <b>E'lon joylanmadi</b>
      O'tib ketgan kun yoki vaqt uchun e'lon yarata olmaysiz
      `

      await this.bot.api.sendMessage(telegramId, text, {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard().webApp('🚗 P0Puti.uz ni ochish', this.miniAppUrl),
      })
    }

    get hasGroup(): boolean {
      return Boolean(this.groupChatId);
    }

    async postToGroup(adId: string, text: string): Promise<number>{
      const message = await this.bot.api.sendMessage(this.groupChatId!, text, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: this.contactButton(adId),
      });

      return message.message_id;
    }

    async editGroupPost(messageId: number, adId: string, text: string, { ended = false } = {}): Promise<void>{
      try{
        await this.bot.api.editMessageText(
          this.groupChatId!, messageId, text, {
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            ...(ended ? {} : { reply_markup: this.contactButton(adId) }),
          });
      }catch(err){
        if(err instanceof GrammyError && err.description.includes('message is not modified')) return;
        throw err;
      }
    }

    private contactButton(adId: string){
      return new InlineKeyboard().url('📞 Bog‘lanish', `${this.miniAppLink}?startapp=ad_${adId}`);
    }

  onModuleInit(): void {
    this.bot.start({
        onStart: (botInfo) => {
          console.log(
              `🤖 Telegram bot started as @${botInfo.username}`,
          );
        },
    }).catch((error) => {
        console.error("❌ Telegram bot failed:", error);
        process.exit(1);
    });
  }

  async onModuleDestroy() {
    await this.bot.stop();
  }
}