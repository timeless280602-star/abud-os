import { describe, expect, it } from 'vitest';
import { routerEndpoint, ROUTER_DEFAULT_URL } from '../shared/router-config';

describe('9Router endpoint', () => {
  it('builds the chat-completions URL from common base URLs', () => {
    expect(routerEndpoint(ROUTER_DEFAULT_URL)).toEqual({ url: 'http://127.0.0.1:20128/v1/chat/completions' });
    expect(routerEndpoint('http://localhost:20128')).toEqual({ url: 'http://localhost:20128/v1/chat/completions' });
    expect(routerEndpoint('http://192.168.1.20:20128/v1/')).toEqual({ url: 'http://192.168.1.20:20128/v1/chat/completions' });
    expect(routerEndpoint('https://router.example.com/v1/chat/completions')).toEqual({ url: 'https://router.example.com/v1/chat/completions' });
  });
  it('refuses URLs that would leak the key or are not web addresses', () => {
    expect(routerEndpoint('')).toHaveProperty('error');
    expect(routerEndpoint('http://router.example.com/v1')).toHaveProperty('error');
    expect(routerEndpoint('http://user:pw@127.0.0.1:20128/v1')).toHaveProperty('error');
    expect(routerEndpoint('file:///etc/passwd')).toHaveProperty('error');
    expect(routerEndpoint('http://127.0.0.1:20128/v1?key=abc')).toHaveProperty('error');
    expect(routerEndpoint('bukan url')).toHaveProperty('error');
  });
});
