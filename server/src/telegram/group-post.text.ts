import { Temporal } from 'temporal-polyfill';
import { escapeHtml } from '../utils/helpers.js';

export type GroupAd = {
    id: bigint;
    type: 'DRIVER' | 'PASSENGER';
    status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';
    fromLocation: string;
    toLocation: string;
    departureTime: Temporal.Instant | null;
    arrivalTime: Temporal.Instant | null;
    seats: number;
    price: number | null;
    luggageAllowed: boolean;
    description: string | null;
    deletedAt: Temporal.Instant | null;
    vehicle: { brand: string; model: string; color: string } | null;
};

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba', 'yakshanba'];

const inTashkent = (t: Temporal.Instant) => t.toZonedDateTimeISO('Asia/Tashkent');
const hhmm = (t: Temporal.ZonedDateTime) => `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;

const groupDigits = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');

export function isLive(ad: GroupAd, now: Temporal.Instant = Temporal.Now.instant()): boolean {
    return (
        ad.status === 'ACTIVE' &&
        ad.deletedAt == null &&
        ad.departureTime != null &&
        Temporal.Instant.compare(ad.departureTime, now) > 0
    );
}

export function groupPostText(ad: GroupAd): string {
    const isDriver = ad.type === 'DRIVER';
    const lines = [
        isDriver ? '🚗 Haydovchi' : '🙋 Yo‘lovchi',
        `<b>${escapeHtml(ad.fromLocation)} → ${escapeHtml(ad.toLocation)}</b>`,
        '',
    ];

    if (ad.departureTime) {
        const departure = inTashkent(ad.departureTime);
        lines.push(`🗓 ${departure.day}-${MONTHS[departure.month - 1]}, ${WEEKDAYS[departure.dayOfWeek - 1]}`);

        let time = `🕗 ${hhmm(departure)}`;
        if (isDriver && ad.arrivalTime) {
            const arrival = inTashkent(ad.arrivalTime);
            const nextDay = !arrival.toPlainDate().equals(departure.toPlainDate());
            time += ` → ${hhmm(arrival)}${nextDay ? ' (ertasi kuni)' : ''}`;
        }
        lines.push(time);
    }

    lines.push(isDriver ? `💺 ${ad.seats} ta bo‘sh joy` : `💺 ${ad.seats} ta joy kerak`);
    lines.push(ad.price != null ? `💰 ${groupDigits(ad.price)} so‘m` : '💰 Kelishiladi');

    if (isDriver) {
        if (ad.vehicle) {
            const car = `${ad.vehicle.brand} ${ad.vehicle.model}`.trim();
            lines.push(`🚘 ${escapeHtml(car)}${ad.vehicle.color ? `, ${escapeHtml(ad.vehicle.color)}` : ''}`);
        }
        lines.push(ad.luggageAllowed ? '🧳 Yuk: mumkin' : '🧳 Yuk: mumkin emas');
    }

    const note = ad.description?.trim();
    if (note) lines.push('', `📝 ${escapeHtml(note)}`);

    return lines.join('\n');
}

export function endedPostText(ad: GroupAd): string {
    const why =
        ad.status === 'CANCELLED' ? '❌ <b>Bekor qilindi</b>'
        : ad.status === 'COMPLETED' ? '✅ <b>Yakunlandi</b>'
        : '⏰ <b>Muddati o‘tdi</b>'; // expired, or departed and not expired yet
    return `${why}\n\n${groupPostText(ad)}`;
}