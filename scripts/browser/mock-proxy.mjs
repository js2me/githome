// Pausing every request also pauses worker module imports, which Puppeteer's
// page-level request handler cannot resume. Mock only provider HTTP routes.
export const mockProxy = async (page, pattern, handle) => {
  const session = await page.createCDPSession();
  session.on('Fetch.requestPaused', ({ requestId, request }) => {
    let handled = false;
    const req = {
      url: () => request.url,
      method: () => request.method,
      postData: () => request.postData,
      headers: () => Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name.toLowerCase(), value])),
      isInterceptResolutionHandled: () => handled,
      continue: () => {
        handled = true;
        return session.send('Fetch.continueRequest', { requestId });
      },
      respond: ({ status, contentType, body = '', headers = {} }) => {
        handled = true;
        const responseHeaders = Object.entries(headers).map(([name, value]) => ({ name, value: String(value) }));
        if (contentType) responseHeaders.push({ name: 'Content-Type', value: contentType });
        return session.send('Fetch.fulfillRequest', {
          requestId, responseCode: status, responseHeaders, body: Buffer.from(body).toString('base64'),
        }).catch((error) => {
          // A navigation can cancel a paused request before the reply arrives.
          if (!/interception|requestId|closed|cancel/i.test(error.message)) throw error;
        });
      },
    };
    void handle(req);
  });
  await session.send('Fetch.enable', { patterns: [{ urlPattern: pattern, requestStage: 'Request' }] });
};
