import { describe, expect, it } from 'vitest';
import { guardWrite } from './write-guard.ts';

const own = {
  host: 'localhost:5180',
  origin: 'http://localhost:5180',
  contentType: 'application/json',
};

describe('guardWrite', () => {
  it.each([
    ['a same-origin PUT', { method: 'PUT', ...own }],
    [
      'a same-origin POST with a charset',
      { method: 'POST', ...own, contentType: 'application/json; charset=utf-8' },
    ],
    ['a cross-origin GET', { method: 'GET', host: own.host, origin: 'https://evil.test' }],
    ['a HEAD with nothing', { method: 'HEAD' }],
  ])('lets through %s', (_name, request) => {
    expect(guardWrite(request)).toBeUndefined();
  });

  it.each([
    ['a cross-origin write', { method: 'PUT', ...own, origin: 'https://evil.test' }],
    ['another port on the same host', { method: 'POST', ...own, origin: 'http://localhost:9999' }],
    ['a write without an Origin', { method: 'PUT', host: own.host, contentType: own.contentType }],
    ['a null Origin', { method: 'PUT', ...own, origin: 'null' }],
    ['a write without a Host', { method: 'PUT', origin: own.origin, contentType: own.contentType }],
    ['a form post', { method: 'POST', ...own, contentType: 'application/x-www-form-urlencoded' }],
    ['plain text', { method: 'POST', ...own, contentType: 'text/plain' }],
    ['no content type', { method: 'PUT', host: own.host, origin: own.origin }],
    ['a look-alike content type', { method: 'PUT', ...own, contentType: 'application/jsonp' }],
    ['a DELETE from another site', { method: 'DELETE', ...own, origin: 'http://evil.test' }],
  ])('refuses %s with 403 and a JSON message', (_name, request) => {
    expect(guardWrite(request)).toEqual({
      status: 403,
      body: { code: 'forbidden', message: expect.any(String) },
    });
  });
});
