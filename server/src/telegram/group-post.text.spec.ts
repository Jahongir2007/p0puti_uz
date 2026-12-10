import { Temporal } from 'temporal-polyfill';
import { endedPostText, GroupAd, groupPostText, isLive } from './group-post.text.js';

// Wednesday 9 December 2026, 08:00 → 12:00 in Tashkent (UTC+5)
const driver: GroupAd = {
    id: 42n,
    type: 'DRIVER',
    status: 'ACTIVE',
    fromLocation: 'Toshkent',
    toLocation: 'Samarqand',
    departureTime: Temporal.Instant.from('2026-12-09T03:00:00Z'),
    arrivalTime: Temporal.Instant.from('2026-12-09T07:00:00Z'),
    seats: 3,
    price: 150000,
    luggageAllowed: true,
    description: 'Konditsioner bor',
    deletedAt: null,
    vehicle: { brand: 'Chevrolet', model: 'Cobalt', color: 'oq' },
};
const passenger: GroupAd = {
    ...driver,
    type: 'PASSENGER',
    departureTime: Temporal.Instant.from('2026-12-09T13:00:00Z'),
    arrivalTime: null,
    seats: 1,
    price: 100000,
    luggageAllowed: false,
    description: '',
    vehicle: null,
};

describe('groupPostText', () => {
    it('a driver ad: route, day, times, free seats, price, car, luggage and note', () => {
        expect(groupPostText(driver)).toBe(
            [
                '🚗 Haydovchi',
                '<b>Toshkent → Samarqand</b>',
                '',
                '🗓 9-dekabr, chorshanba',
                '🕗 08:00 → 12:00',
                '💺 3 ta bo‘sh joy',
                '💰 150\u00A0000 so‘m',
                '🚘 Chevrolet Cobalt, oq',
                '🧳 Yuk: mumkin',
                '',
                '📝 Konditsioner bor',
            ].join('\n'),
        );
    });

    it('a passenger ad: seats needed, no car, luggage or empty note', () => {
        expect(groupPostText(passenger)).toBe(
            [
                '🙋 Yo‘lovchi',
                '<b>Toshkent → Samarqand</b>',
                '',
                '🗓 9-dekabr, chorshanba',
                '🕗 18:00',
                '💺 1 ta joy kerak',
                '💰 100\u00A0000 so‘m',
            ].join('\n'),
        );
    });

    it('uses Tashkent time: 21:30 UTC is already the next day there', () => {
        const late = { ...passenger, departureTime: Temporal.Instant.from('2026-12-31T21:30:00Z') };
        expect(groupPostText(late)).toContain('🗓 1-yanvar, juma\n🕗 02:30');
    });

    it('says when a driver arrives the next day', () => {
        const night = {
            ...driver,
            departureTime: Temporal.Instant.from('2026-12-09T17:00:00Z'), // 22:00
            arrivalTime: Temporal.Instant.from('2026-12-09T22:00:00Z'), // 03:00 the next day
        };
        expect(groupPostText(night)).toContain('🕗 22:00 → 03:00 (ertasi kuni)');
    });

    it('a negotiable price, and no luggage', () => {
        const text = groupPostText({ ...driver, price: null, luggageAllowed: false });
        expect(text).toContain('💰 Kelishiladi');
        expect(text).toContain('🧳 Yuk: mumkin emas');
    });

    it("escapes what users typed, so it can't break Telegram's HTML", () => {
        const text = groupPostText({ ...driver, fromLocation: 'A<b>', description: '<a href="x">click</a> & go' });
        expect(text).toContain('<b>A&lt;b&gt; → Samarqand</b>');
        expect(text).toContain('📝 &lt;a href="x"&gt;click&lt;/a&gt; &amp; go');
    });
});

describe('endedPostText', () => {
    it.each([
        ['CANCELLED', '❌ <b>Bekor qilindi</b>'],
        ['EXPIRED', '⏰ <b>Muddati o‘tdi</b>'],
        ['COMPLETED', '✅ <b>Yakunlandi</b>'],
        ['ACTIVE', '⏰ <b>Muddati o‘tdi</b>'], // departed, the daily expiry hasn't run yet
    ] as const)('%s: says why on top, then the ad as it was', (status, why) => {
        expect(endedPostText({ ...driver, status })).toBe(`${why}\n\n${groupPostText(driver)}`);
    });
});

describe('isLive', () => {
    const before = Temporal.Instant.from('2026-12-09T02:00:00Z');
    it('active and not departed yet', () => expect(isLive(driver, before)).toBe(true));
    it('departed', () => expect(isLive(driver, Temporal.Instant.from('2026-12-09T03:00:00Z'))).toBe(false));
    it.each(['CANCELLED', 'EXPIRED', 'COMPLETED'] as const)('%s', (status) => expect(isLive({ ...driver, status }, before)).toBe(false));
    it('deleted', () => expect(isLive({ ...driver, deletedAt: before }, before)).toBe(false));
});
