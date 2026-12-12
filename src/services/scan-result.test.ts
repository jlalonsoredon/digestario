import { createAnswerChannel } from './scan-result';

describe('answer channel between a form and the screen it opens (T027)', () => {
  it('delivers the answer to the request with that id', async () => {
    const channel = createAnswerChannel<string>();
    const request = channel.request();
    expect(channel.deliver(request.id, '2000000000015')).toBe(true);
    await expect(request.result).resolves.toBe('2000000000015');
  });

  it('gives null when the screen is left without an answer', async () => {
    const channel = createAnswerChannel<string>();
    const request = channel.request();
    channel.cancel(request.id);
    await expect(request.result).resolves.toBeNull();
  });

  it('answers each request once: later answers are ignored', async () => {
    const channel = createAnswerChannel<string>();
    const request = channel.request();
    channel.deliver(request.id, 'first');
    expect(channel.deliver(request.id, 'second')).toBe(false);
    channel.cancel(request.id);
    await expect(request.result).resolves.toBe('first');
  });

  it('ignores answers for unknown ids', () => {
    const channel = createAnswerChannel<string>();
    expect(channel.deliver('nope', 'x')).toBe(false);
    expect(() => channel.cancel('nope')).not.toThrow();
  });

  it('a new request cancels one still waiting, so only one screen answers', async () => {
    const channel = createAnswerChannel<string>();
    const first = channel.request();
    const second = channel.request();
    expect(first.id).not.toBe(second.id);
    await expect(first.result).resolves.toBeNull();
    expect(channel.deliver(first.id, 'late')).toBe(false);
    channel.deliver(second.id, 'ok');
    await expect(second.result).resolves.toBe('ok');
  });
});
