import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthError, fetchCategories, fetchMe } from './api';

function respond(body: unknown, status = 200) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('graphql requests', () => {
  it('send the token as a bearer header', async () => {
    const fetchMock = respond({ data: { categories: [] } });
    await fetchCategories('secret-token');
    const init = fetchMock.mock.calls[0][1];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
    expect(JSON.parse(init.body as string).query).not.toContain('userId');
  });

  it('turn a refused token into AuthError', async () => {
    respond({ errors: [{ message: 'Missing or invalid token.', extensions: { code: 'UNAUTHENTICATED' } }], data: { me: null } });
    await expect(fetchMe('wrong')).rejects.toBeInstanceOf(AuthError);
  });

  it('keep other errors as plain errors', async () => {
    respond({ errors: [{ message: 'Database unavailable.' }] });
    const error = await fetchMe('token').catch((e) => e);
    expect(error).not.toBeInstanceOf(AuthError);
    expect(error.message).toBe('Database unavailable.');
  });

  it('report HTTP failures with the status', async () => {
    respond({}, 502);
    await expect(fetchMe('token')).rejects.toThrow('502');
  });
});
