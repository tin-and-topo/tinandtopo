(function () {
  var form = document.getElementById('map-request');
  if (!form) return;

  var statusEl = document.getElementById('form-status');
  var briefWrap = document.getElementById('brief-fallback');
  var briefField = document.getElementById('brief-text');
  var copyButton = document.getElementById('copy-brief');
  var submitButton = form.querySelector('button[type="submit"]');
  var requiredNames = ['name', 'email', 'service_type', 'map_title', 'area', 'timeline'];

  function trimmed(name) {
    var field = form.elements.namedItem(name);
    return field ? String(field.value || '').trim() : '';
  }

  function setFieldError(name, message) {
    var field = form.elements.namedItem(name);
    if (field && field.setCustomValidity) field.setCustomValidity(message || '');
  }

  function validate() {
    requiredNames.forEach(function (name) {
      setFieldError(name, '');
    });

    if (!trimmed('name')) setFieldError('name', 'Add your name.');
    if (!trimmed('email')) setFieldError('email', 'Add an email address.');
    if (!trimmed('service_type')) setFieldError('service_type', 'Choose a map or service type.');
    if (!trimmed('map_title')) setFieldError('map_title', 'Add a map title.');
    if (!trimmed('area')) setFieldError('area', 'Add the project area or scope.');
    if (!trimmed('timeline')) setFieldError('timeline', 'Add a target timeline.');

    var email = trimmed('email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError('email', 'Add a valid email address.');
    }

    return form.reportValidity();
  }

  function briefLines() {
    return [
      'Name: ' + trimmed('name'),
      'Email: ' + trimmed('email'),
      'Map or service type: ' + trimmed('service_type'),
      'Map title: ' + trimmed('map_title'),
      'Project area / scope: ' + trimmed('area'),
      'Target timeline: ' + trimmed('timeline'),
      'Notes: ' + (trimmed('notes') || '(none)')
    ];
  }

  function briefText() {
    return briefLines().join('\n');
  }

  function mailtoHref() {
    return 'mailto:colin@tinandtopo.com?subject='
      + encodeURIComponent('A map for tin+topo')
      + '&body='
      + encodeURIComponent(briefText());
  }

  function showStatus(message) {
    if (!statusEl) return;
    statusEl.hidden = false;
    statusEl.textContent = message;
  }

  function showBriefFallback() {
    if (briefField) briefField.value = briefText();
    if (briefWrap) briefWrap.hidden = false;
  }

  function hideBriefFallback() {
    if (briefField) briefField.value = '';
    if (briefWrap) briefWrap.hidden = true;
  }

  function openMailtoFallback(reason) {
    showBriefFallback();
    showStatus(reason + ' A draft should open in your email app. You can also copy the brief and send it to colin@tinandtopo.com.');
    window.location.href = mailtoHref();
  }

  form.addEventListener('input', function (event) {
    if (event.target && event.target.setCustomValidity) event.target.setCustomValidity('');
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!validate()) return;

    var payload = {
      name: trimmed('name'),
      email: trimmed('email'),
      service_type: trimmed('service_type'),
      map_title: trimmed('map_title'),
      area: trimmed('area'),
      timeline: trimmed('timeline'),
      notes: trimmed('notes'),
      hp_leave_blank: trimmed('hp_leave_blank')
    };

    if (submitButton) submitButton.disabled = true;

    fetch(form.getAttribute('action') || '/api/map-request', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    }).then(function (response) {
      return response.json().then(function (data) {
        return { ok: response.ok, status: response.status, data: data || {} };
      }).catch(function () {
        return { ok: false, status: response.status, data: {} };
      });
    }).then(function (result) {
      if (result.ok && result.data && result.data.delivered) {
        showStatus('Request sent. This is a request, not a charge. Payment happens after the map is confirmed.');
        hideBriefFallback();
        form.reset();
        return;
      }
      if (result.status === 400) {
        showStatus((result.data && result.data.error) || 'Check the form and try again.');
        return;
      }
      if (result.data && result.data.fallback === 'mailto') {
        openMailtoFallback(result.data.error || 'The request could not be delivered from this page.');
        return;
      }
      openMailtoFallback('The request could not be delivered from this page.');
    }).catch(function () {
      openMailtoFallback('The request could not be delivered from this page.');
    }).then(function () {
      if (submitButton) submitButton.disabled = false;
    });
  });

  if (copyButton) {
    copyButton.addEventListener('click', function () {
      if (!validate()) return;
      var text = briefText();
      if (briefField) briefField.value = text;
      if (briefWrap) briefWrap.hidden = false;

      function copied() {
        showStatus('Brief copied. Paste it into an email to colin@tinandtopo.com. This is a request, not a charge.');
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(copied).catch(function () {
          if (briefField) {
            briefField.focus();
            briefField.select();
          }
          showStatus('Copy the brief below and send it to colin@tinandtopo.com.');
        });
      } else if (briefField) {
        briefField.focus();
        briefField.select();
        showStatus('Copy the brief below and send it to colin@tinandtopo.com.');
      }
    });
  }
})();
