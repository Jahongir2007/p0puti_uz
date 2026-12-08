import { whoIsAsking } from './who-is-asking.js';

const jwt = (payload: object) => `x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;
const initData = (user: object) => new URLSearchParams({ auth_date: '1', user: JSON.stringify(user), hash: 'h' }).toString();

describe('whoIsAsking', () => {
    it('counts a logged-in user by their account, whatever their IP', () => {
        expect(whoIsAsking({ headers: { authorization: `Bearer ${jwt({ sub: '42' })}` }, ip: '1.2.3.4' })).toBe('user:42');
    });

    it('counts a login by its Telegram id', () => {
        expect(whoIsAsking({ headers: {}, body: { initData: initData({ id: 777, first_name: 'A' }) }, ip: '1.2.3.4' })).toBe('telegram:777');
    });

    it('falls back to the IP for anything else, or a token / initData it cannot read', () => {
        expect(whoIsAsking({ headers: {}, ip: '1.2.3.4' })).toBe('ip:1.2.3.4');
        expect(whoIsAsking({ headers: { authorization: 'Bearer not-a-jwt' }, ip: '1.2.3.4' })).toBe('ip:1.2.3.4');
        expect(whoIsAsking({ headers: {}, body: { initData: 'user=%7Bbroken' }, ip: '1.2.3.4' })).toBe('ip:1.2.3.4');
    });
});