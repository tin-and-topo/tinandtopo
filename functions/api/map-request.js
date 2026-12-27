const TO_EMAIL = 'colin@tinandtopo.com';
const REQUIRED = ['name', 'email', 'service_type', 'map_title', 'area', 'timeline'];

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

function html(body, status) {
  return new Response(body, {
    status: status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function trimValue(value) {
  return String(value == null ? '' : value).trim();
}

function readFields(source) {
  return {
    name: trimValue(source.name),
    email: trimValue(source.email),
    service_type: trimValue(source.service_type),
    map_title: trimValue(source.map_title),
    area: trimValue(source.area),
    timeline: trimValue(source.timeline),
    notes: trimValue(source.notes),
    hp_leave_blank: trimValue(source.hp_leave_blank)
  };
}

function validate(fields) {
  if (fields.hp_leave_blank) return 'Unable to accept this request.';
  for (const key of REQUIRED) {
    if (!fields[key]) {
      if (key === 'map_title') return 'A map request needs a map title.';
      if (key === 'area') return 'A map request needs a project area or scope.';
      return 'Add every required field. Spaces alone do not count.';
    }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) {
    return 'Add a valid email address.';
  }
  return '';
}

function briefText(fields) {
  return [
    'Name: ' + fields.name,
    'Email: ' + fields.email,
    'Map or service type: ' + fields.service_type,
    'Map title: ' + fields.map_title,
    'Project area / scope: ' + fields.area,
    'Target timeline: ' + fields.timeline,
    'Notes: ' + (fields.notes || '(none)')
  ].join('\n');
}

function wantsJson(request) {
  const accept = request.headers.get('Accept') || '';
  const type = request.headers.get('Content-Type') || '';
  return accept.includes('application/json') || type.includes('application/json');
}

async function parseBody(request) {
  const type = request.headers.get('Content-Type') || '';
  if (type.includes('application/json')) {
    const data = await request.json();
    return readFields(data && typeof data === 'object' ? data : {});
  }
  const form = await request.formData();
  const source = {};
  for (const [key, value] of form.entries()) source[key] = value;
  return readFields(source);
}

function emailConfigured(env) {
  const from = trimValue(env.CONTACT_FROM_EMAIL);
  if (!from) return false;
  if (trimValue(env.CF_ACCOUNT_ID) && trimValue(env.CF_EMAIL_TOKEN)) return true;
  if (trimValue(env.RESEND_API_KEY)) return true;
  return false;
}

async function sendWithCloudflare(env, fields, text) {
  const response = await fetch(
    'https://api.cloudflare.com/client/v4/accounts/' + env.CF_ACCOUNT_ID + '/email/sending/send',
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.CF_EMAIL_TOKEN,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        to: TO_EMAIL,
        from: env.CONTACT_FROM_EMAIL,
        reply_to: fields.email,
        subject: 'A map for tin+topo: ' + fields.map_title,
        text: text
      })
    }
  );
  return response.ok;
}

async function sendWithResend(env, fields, text) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: env.CONTACT_FROM_EMAIL,
      to: [TO_EMAIL],
      reply_to: fields.email,
      subject: 'A map for tin+topo: ' + fields.map_title,
      text: text
    })
  });
  return response.ok;
}

async function deliver(env, fields, text) {
  if (trimValue(env.CF_ACCOUNT_ID) && trimValue(env.CF_EMAIL_TOKEN) && trimValue(env.CONTACT_FROM_EMAIL)) {
    return sendWithCloudflare(env, fields, text);
  }
  if (trimValue(env.RESEND_API_KEY) && trimValue(env.CONTACT_FROM_EMAIL)) {
    return sendWithResend(env, fields, text);
  }
  return false;
}

function fallbackPage(fields, message) {
  const brief = escapeHtml(briefText(fields));
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Send the map request · tin+topo</title><link rel="stylesheet" href="/site.css"></head><body><main class="page"><p class="kicker">Contact</p><h1>Send the request by email.</h1><p class="lede">'
    + escapeHtml(message)
    + '</p><p>Write to <a href="mailto:' + TO_EMAIL + '">' + TO_EMAIL + '</a>. Payment is not collected on this page.</p><pre class="brief-fallback">'
    + brief
    + '</pre><p class="actions"><a class="button button-primary" href="/contact/">Back to the form</a></p></main></body></html>';
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let fields;
  try {
    fields = await parseBody(request);
  } catch (error) {
    const message = 'The request could not be read.';
    return wantsJson(request)
      ? json({ ok: false, error: message, fallback: 'mailto' }, 400)
      : html(fallbackPage(readFields({}), message), 400);
  }

  const error = validate(fields);
  if (error) {
    return wantsJson(request)
      ? json({ ok: false, error: error, fallback: 'mailto' }, 400)
      : html(fallbackPage(fields, error), 400);
  }

  const text = briefText(fields);

  if (!emailConfigured(env)) {
    const message = 'The studio inbox is not connected on this host yet.';
    return wantsJson(request)
      ? json({ ok: false, delivered: false, fallback: 'mailto', error: message }, 503)
      : html(fallbackPage(fields, message), 503);
  }

  try {
    const delivered = await deliver(env, fields, text);
    if (!delivered) {
      const message = 'The request could not be delivered from this page.';
      return wantsJson(request)
        ? json({ ok: false, delivered: false, fallback: 'mailto', error: message }, 502)
        : html(fallbackPage(fields, message), 502);
    }
  } catch (err) {
    const message = 'The request could not be delivered from this page.';
    return wantsJson(request)
      ? json({ ok: false, delivered: false, fallback: 'mailto', error: message }, 502)
      : html(fallbackPage(fields, message), 502);
  }

  if (wantsJson(request)) {
    return json({ ok: true, delivered: true }, 200);
  }
  return html(
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Request received · tin+topo</title><link rel="stylesheet" href="/site.css"></head><body><main class="page"><p class="kicker">Contact</p><h1>Request received.</h1><p class="lede">This is a request, not a charge. Payment happens after the map is confirmed.</p><p class="actions"><a class="button button-primary" href="/">Back to the studio</a></p></main></body></html>',
    200
  );
}

export async function onRequest(context) {
  if (context.request.method === 'POST') return onRequestPost(context);
  return json({ ok: false, error: 'POST a map request to this endpoint.' }, 405);
}
