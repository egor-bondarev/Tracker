import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthError, deleteCategory, fetchCategories, fetchMe, updateTask } from './api';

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

describe('deleteCategory', () => {
  it.each([
    [undefined, '/api/categories/7'],
    [{ moveTo: 3 }, '/api/categories/7?move_to=3'],
    ['detach' as const, '/api/categories/7?detach_tasks=true'],
  ])('sends DELETE with the tasks fate %j', async (fate, url) => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await deleteCategory('secret-token', 7, fate);
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe(url);
    expect(init.method).toBe('DELETE');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
  });

  it('shows the server detail on failure', async () => {
    respond({ detail: 'Category "Работа" has 2 tasks.' }, 409);
    await expect(deleteCategory('token', 7)).rejects.toThrow('has 2 tasks');
  });

  it('turns 401 into AuthError', async () => {
    respond({ detail: 'Missing or invalid token.' }, 401);
    await expect(deleteCategory('token', 7)).rejects.toBeInstanceOf(AuthError);
  });
});

describe('updateTask', () => {
  it('sends PATCH with the changed fields only', async () => {
    const fetchMock = respond({ id: 7 });
    await updateTask('secret-token', 7, { category_id: null });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/tasks/7');
    expect(init.method).toBe('PATCH');
    expect(init.headers).toEqual({ Authorization: 'Bearer secret-token', 'Content-Type': 'application/json' });
    expect(init.body).toBe('{"category_id":null}');
  });

  it('shows the server detail on failure', async () => {
    respond({ detail: 'Finish time is before start time.' }, 422);
    await expect(updateTask('token', 7, {})).rejects.toThrow('before start');
  });
});
