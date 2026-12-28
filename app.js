import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://ktcjtrxuzahqcxjugpdd.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_MF_q2sU2BJYbT7yt9MnBzg_Y3SZi_K6';
const PENDING_AUTH_ID_KEY = 'pending_authorization_id';
const BASE_PATH = '/lucky-office-consent';

try {
  const initialAuthId = (new URLSearchParams(window.location.search).get('authorization_id') || '').trim();
  if (initialAuthId) {
    sessionStorage.setItem(PENDING_AUTH_ID_KEY, initialAuthId);
  }
} catch {
  // Ignore storage errors in restricted browsing contexts
}

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'className') {
      node.className = value;
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'dataset' && typeof value === 'object') {
      for (const [dKey, dVal] of Object.entries(value)) {
        node.dataset[dKey] = dVal;
      }
    } else if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

function setView(root, ...nodes) {
  root.replaceChildren(...nodes.flat().filter(Boolean));
}

function isSafeRedirectUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    const blocked = new Set(['javascript:', 'data:', 'vbscript:', 'file:']);
    return !blocked.has(parsed.protocol.toLowerCase());
  } catch {
    return false;
  }
}

function formatKoreanAuthError(error) {
  if (!error) return '알 수 없는 오류가 발생했습니다.';
  const raw = typeof error === 'string' ? error : error.message || String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return '이메일 또는 비밀번호가 올바르지 않습니다.';
  }
  if (lower.includes('email not confirmed')) {
    return '이메일 인증이 완료되지 않았습니다.';
  }
  if (lower.includes('signups not allowed') || lower.includes('signup is disabled')) {
    return '공개 회원가입이 비활성화되어 있습니다. 등록된 관리자 계정으로 로그인해 주세요.';
  }
  if (lower.includes('otp') && (lower.includes('expired') || lower.includes('invalid'))) {
    return '인증 코드가 올바르지 않거나 만료되었습니다. 새 코드를 요청해 주세요.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
  }
  if (lower.includes('expired') || lower.includes('not found') || lower.includes('invalid authorization')) {
    return `인증 요청이 만료되었거나 유효하지 않습니다. 요청 앱에서 다시 연결을 시작해 주세요. (${raw})`;
  }
  return raw;
}

async function copyText(text, button) {
  if (!text) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    const prev = button.textContent;
    button.textContent = '복사됨';
    button.classList.add('copied');
    window.setTimeout(() => {
      button.textContent = prev;
      button.classList.remove('copied');
    }, 1800);
  } catch {
    button.textContent = '복사 실패';
    window.setTimeout(() => {
      button.textContent = '복사';
    }, 1800);
  }
}

function buildCopyableDetail({ label, value, mono = true, hint = null }) {
  const safeValue = value || '-';
  const copyButton = value
    ? el(
        'button',
        {
          type: 'button',
          className: 'copy-btn',
          onClick: (e) => copyText(value, e.currentTarget),
        },
        '복사'
      )
    : null;

  return el(
    'div',
    { className: 'detail-item' },
    el(
      'div',
      { className: 'detail-item-header' },
      el('span', { className: 'detail-label' }, label),
      copyButton
    ),
    el('div', { className: mono ? 'detail-value-mono' : 'detail-value' }, safeValue),
    hint ? el('div', { className: 'field-hint', style: 'margin-top: 4px;' }, hint) : null
  );
}

function buildLoadingView(message) {
  return el(
    'div',
    { className: 'loading-box' },
    el('div', { className: 'spinner', 'aria-hidden': 'true' }),
    el('div', {}, message)
  );
}

function buildSignInCard({ title, subtitle, redirectUrlForOtp, onSignedIn }) {
  let mode = 'password';
  let otpSent = false;
  let lastOtpEmail = '';
  const container = el('div');

  function render() {
    const feedback = el('div');

    function showFeedback(type, message) {
      feedback.replaceChildren(
        el('div', { className: `notice notice-${type}`, role: 'alert' }, message)
      );
    }

    const tabs = el(
      'div',
      { className: 'tabs', role: 'tablist' },
      el(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': String(mode === 'password'),
          className: `tab-btn${mode === 'password' ? ' active' : ''}`,
          onClick: () => {
            mode = 'password';
            render();
          },
        },
        '이메일 · 비밀번호'
      ),
      el(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': String(mode === 'otp'),
          className: `tab-btn${mode === 'otp' ? ' active' : ''}`,
          onClick: () => {
            mode = 'otp';
            render();
          },
        },
        '이메일 OTP / 매직 링크'
      )
    );

    let formNode;

    if (mode === 'password') {
      const emailInput = el('input', {
        id: 'login-email',
        type: 'email',
        name: 'email',
        autocomplete: 'username',
        placeholder: 'owner@example.com',
        required: true,
        value: lastOtpEmail,
      });
      const passwordInput = el('input', {
        id: 'login-password',
        type: 'password',
        name: 'password',
        autocomplete: 'current-password',
        placeholder: '비밀번호 입력',
        required: true,
      });
      const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary' }, '로그인');

      formNode = el(
        'form',
        {
          className: 'form-stack',
          onSubmit: async (event) => {
            event.preventDefault();
            feedback.replaceChildren();
            const email = emailInput.value.trim();
            const password = passwordInput.value;
            if (!email || !password) {
              showFeedback('error', '이메일과 비밀번호를 모두 입력해 주세요.');
              return;
            }
            submitBtn.disabled = true;
            submitBtn.textContent = '로그인 중...';
            try {
              const { data, error } = await supabase.auth.signInWithPassword({ email, password });
              if (error) {
                showFeedback('error', formatKoreanAuthError(error));
                return;
              }
              if (data?.session) {
                await onSignedIn(data.session);
              } else {
                const { data: sessionData } = await supabase.auth.getSession();
                if (sessionData?.session) {
                  await onSignedIn(sessionData.session);
                } else {
                  showFeedback('error', '로그인 세션을 확인할 수 없습니다. 다시 시도해 주세요.');
                }
              }
            } catch (err) {
              showFeedback('error', formatKoreanAuthError(err));
            } finally {
              submitBtn.disabled = false;
              submitBtn.textContent = '로그인';
            }
          },
        },
        el('div', { className: 'field' }, el('label', { for: 'login-email' }, '이메일'), emailInput),
        el('div', { className: 'field' }, el('label', { for: 'login-password' }, '비밀번호'), passwordInput),
        submitBtn
      );
    } else {
      const emailInput = el('input', {
        id: 'otp-email',
        type: 'email',
        name: 'email',
        autocomplete: 'username',
        placeholder: 'owner@example.com',
        required: true,
        value: lastOtpEmail,
      });
      const tokenInput = el('input', {
        id: 'otp-token',
        type: 'text',
        inputmode: 'numeric',
        autocomplete: 'one-time-code',
        placeholder: '6~8자리 인증 코드 입력',
        maxlength: '12',
      });
      const sendBtn = el(
        'button',
        {
          type: 'button',
          className: otpSent ? 'btn btn-secondary' : 'btn btn-primary',
          onClick: async () => {
            feedback.replaceChildren();
            const email = emailInput.value.trim();
            if (!email) {
              showFeedback('error', '먼저 이메일 주소를 입력해 주세요.');
              return;
            }
            lastOtpEmail = email;
            sendBtn.disabled = true;
            sendBtn.textContent = '전송 중...';
            try {
              const { error } = await supabase.auth.signInWithOtp({
                email,
                options: {
                  shouldCreateUser: false,
                  emailRedirectTo: redirectUrlForOtp,
                },
              });
              if (error) {
                showFeedback('error', formatKoreanAuthError(error));
                return;
              }
              otpSent = true;
              render();
            } catch (err) {
              showFeedback('error', formatKoreanAuthError(err));
            } finally {
              sendBtn.disabled = false;
              sendBtn.textContent = otpSent ? '인증 메일 다시 보내기' : '인증 코드 / 매직 링크 받기';
            }
          },
        },
        otpSent ? '인증 메일 다시 보내기' : '인증 코드 / 매직 링크 받기'
      );

      const verifyBtn = el('button', { type: 'submit', className: 'btn btn-primary' }, '인증 코드로 로그인');

      formNode = el(
        'form',
        {
          className: 'form-stack',
          onSubmit: async (event) => {
            event.preventDefault();
            feedback.replaceChildren();
            const email = emailInput.value.trim();
            const token = tokenInput.value.trim().replace(/\s+/g, '');
            if (!email || !token) {
              showFeedback('error', '이메일과 받은 인증 코드를 모두 입력해 주세요.');
              return;
            }
            verifyBtn.disabled = true;
            verifyBtn.textContent = '확인 중...';
            try {
              const { data, error } = await supabase.auth.verifyOtp({
                email,
                token,
                type: 'email',
              });
              if (error) {
                showFeedback('error', formatKoreanAuthError(error));
                return;
              }
              if (data?.session) {
                await onSignedIn(data.session);
              } else {
                const { data: sessionData } = await supabase.auth.getSession();
                if (sessionData?.session) {
                  await onSignedIn(sessionData.session);
                } else {
                  showFeedback('error', '인증은 완료되었으나 세션을 불러오지 못했습니다.');
                }
              }
            } catch (err) {
              showFeedback('error', formatKoreanAuthError(err));
            } finally {
              verifyBtn.disabled = false;
              verifyBtn.textContent = '인증 코드로 로그인';
            }
          },
        },
        otpSent
          ? el(
              'div',
              { className: 'notice notice-success' },
              `${lastOtpEmail} 주소로 인증 메일을 보냈습니다. 메일의 매직 링크를 클릭하거나 6~8자리 인증 코드를 아래에 입력하세요.`
            )
          : null,
        el('div', { className: 'field' }, el('label', { for: 'otp-email' }, '이메일'), emailInput),
        sendBtn,
        el(
          'div',
          { className: 'field' },
          el('label', { for: 'otp-token' }, '이메일 인증 코드 (6~8자리)'),
          tokenInput,
          el('div', { className: 'field-hint' }, '매직 링크를 직접 클릭하거나, 메일에 표시된 숫자 코드를 입력해 로그인할 수 있습니다.')
        ),
        verifyBtn
      );
    }

    container.replaceChildren(
      el('h1', { className: 'card-title' }, title),
      el('p', { className: 'card-subtitle' }, subtitle),
      el(
        'div',
        { className: 'notice notice-info' },
        '공개 회원가입은 비활성화되어 있습니다. 사전에 등록된 럭키 비서실 소유자 계정으로만 로그인할 수 있습니다.'
      ),
      feedback,
      tabs,
      formNode
    );
  }

  render();
  return container;
}

async function initLandingPage(root) {
  setView(root, buildLoadingView('로그인 상태를 확인하는 중입니다...'));

  async function renderState() {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      setView(
        root,
        el('h1', { className: 'card-title' }, '럭키 비서실 OAuth 인증'),
        el('div', { className: 'notice notice-error' }, formatKoreanAuthError(error))
      );
      return;
    }

    const session = data?.session || null;
    const pendingAuthId = sessionStorage.getItem(PENDING_AUTH_ID_KEY);

    if (!session) {
      setView(
        root,
        buildSignInCard({
          title: '럭키 비서실 OAuth 2.1 인증',
          subtitle:
            '이 페이지는 럭키 비서실 전용 비공개 OAuth 2.1 인증·승인 페이지입니다. 소유자 계정으로 로그인해 세션 상태와 사용자 UUID를 확인할 수 있습니다.',
          redirectUrlForOtp: window.location.origin + BASE_PATH + '/',
          onSignedIn: async () => {
            await renderState();
          },
        })
      );
      return;
    }

    const signOutBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn-danger-outline',
        onClick: async () => {
          signOutBtn.disabled = true;
          signOutBtn.textContent = '로그아웃 중...';
          await supabase.auth.signOut();
          await renderState();
        },
      },
      '로그아웃'
    );

    const pendingBanner = pendingAuthId
      ? el(
          'div',
          { className: 'notice notice-warning' },
          el('div', { style: 'margin-bottom: 8px;' }, '진행 중인 OAuth 승인 요청이 있습니다.'),
          el(
            'a',
            {
              className: 'btn btn-primary',
              href: `${BASE_PATH}/oauth/consent?authorization_id=${encodeURIComponent(pendingAuthId)}`,
            },
            '승인 화면으로 계속하기'
          )
        )
      : null;

    setView(
      root,
      el('h1', { className: 'card-title' }, '럭키 비서실 OAuth 2.1 인증'),
      el(
        'p',
        { className: 'card-subtitle' },
        '이 페이지는 럭키 비서실 전용 비공개 OAuth 2.1 승인 페이지입니다. 외부 클라이언트(MCP 등)의 연결 요청 시 승인 화면으로 이동합니다.'
      ),
      pendingBanner,
      el(
        'div',
        { className: 'status-row' },
        el(
          'div',
          { className: 'status-user' },
          el('div', { className: 'status-label' }, '현재 로그인 계정'),
          el('div', { className: 'status-email' }, session.user?.email || '(이메일 없음)')
        ),
        el('span', { className: 'badge badge-success' }, '로그인됨')
      ),
      el(
        'div',
        { className: 'detail-list' },
        buildCopyableDetail({
          label: '사용자 UUID (sub)',
          value: session.user?.id || '',
          mono: true,
          hint: '접근 권한(principal) 등록 시 사용하는 소유자 고유 식별자입니다.',
        })
      ),
      el('div', { className: 'actions-stack' }, signOutBtn)
    );
  }

  await renderState();
}

async function initConsentPage(root) {
  let busyAction = false;

  const urlParams = new URLSearchParams(window.location.search);
  let authorizationId = (urlParams.get('authorization_id') || '').trim();

  if (authorizationId) {
    sessionStorage.setItem(PENDING_AUTH_ID_KEY, authorizationId);
  } else {
    const stored = (sessionStorage.getItem(PENDING_AUTH_ID_KEY) || '').trim();
    if (stored) {
      authorizationId = stored;
    }
  }

  function showMissingAuthId(session) {
    const extra = session
      ? el(
          'div',
          { className: 'detail-list', style: 'margin-top: 16px;' },
          buildCopyableDetail({
            label: '현재 로그인된 사용자 UUID (sub)',
            value: session.user?.id || '',
            mono: true,
          })
        )
      : null;

    setView(
      root,
      el('h1', { className: 'card-title' }, '인증 요청 정보가 없습니다'),
      el(
        'div',
        { className: 'notice notice-error' },
        'URL에 authorization_id 파라미터가 없거나 만료되었습니다. 연결하려는 앱(MCP 클라이언트 등)에서 OAuth 로그인을 다시 시작해 주세요.'
      ),
      extra,
      el(
        'div',
        { className: 'actions-stack' },
        el('a', { className: 'btn btn-secondary', href: `${BASE_PATH}/` }, '메인 페이지로 이동')
      )
    );
  }

  function showRedirectingView(title, message, redirectUrl) {
    sessionStorage.removeItem(PENDING_AUTH_ID_KEY);
    if (!isSafeRedirectUrl(redirectUrl)) {
      setView(
        root,
        el('h1', { className: 'card-title' }, '리다이렉트 URL 오류'),
        el(
          'div',
          { className: 'notice notice-error' },
          '허용되지 않은 리다이렉트 URL 형식이어서 이동을 중단했습니다.'
        )
      );
      return;
    }

    setView(
      root,
      el('h1', { className: 'card-title' }, title),
      el('div', { className: 'notice notice-success' }, message),
      buildLoadingView('요청 앱으로 이동하는 중입니다...'),
      el(
        'div',
        { className: 'actions-stack' },
        el('a', { className: 'btn btn-secondary', href: redirectUrl }, '자동 이동되지 않으면 여기를 클릭하세요')
      )
    );

    window.setTimeout(() => {
      window.location.assign(redirectUrl);
    }, 350);
  }

  async function loadConsentDetails(session) {
    if (!authorizationId) {
      showMissingAuthId(session);
      return;
    }

    setView(root, buildLoadingView('OAuth 승인 요청 정보를 불러오는 중입니다...'));

    try {
      if (!supabase.auth.oauth || typeof supabase.auth.oauth.getAuthorizationDetails !== 'function') {
        throw new Error('현재 브라우저에서 Supabase OAuth 2.1 SDK를 사용할 수 없습니다.');
      }

      const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);

      if (error) {
        setView(
          root,
          el('h1', { className: 'card-title' }, '승인 요청을 불러올 수 없습니다'),
          el('div', { className: 'notice notice-error' }, formatKoreanAuthError(error)),
          el(
            'div',
            { className: 'actions-stack' },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary',
                onClick: () => loadConsentDetails(session),
              },
              '다시 시도'
            ),
            el('a', { className: 'btn btn-secondary', href: `${BASE_PATH}/` }, '메인 페이지로 이동')
          )
        );
        return;
      }

      if (data && data.redirect_url && !data.authorization_id) {
        showRedirectingView(
          '이미 승인된 요청입니다',
          '기존 승인 내역이 확인되어 요청 앱으로 바로 이동합니다.',
          data.redirect_url
        );
        return;
      }

      if (!data) {
        throw new Error('승인 요청 응답이 비어 있습니다.');
      }

      const clientName = data.client?.name || data.client?.id || '이름 없는 OAuth 앱';
      const clientId = data.client?.id || '';
      const userId = session.user?.id || data.user?.id || '';
      const userEmail = session.user?.email || data.user?.email || '(이메일 없음)';
      const redirectUri = data.redirect_uri || '';
      const rawScope = (data.scope || '').trim();
      const scopes = rawScope ? rawScope.split(/\s+/).filter(Boolean) : [];

      const errorBox = el('div');

      const scopeContent =
        scopes.length > 0
          ? el(
              'div',
              { className: 'scope-list' },
              ...scopes.map((s) => el('span', { className: 'badge-scope' }, s))
            )
          : el('div', { className: 'detail-value' }, '기본 권한 (요청된 추가 scope 없음)');

      const approveBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-primary',
          onClick: async () => {
            if (busyAction) return;
            busyAction = true;
            errorBox.replaceChildren();
            approveBtn.disabled = true;
            denyBtn.disabled = true;
            approveBtn.textContent = '승인 처리 중...';

            try {
              const res = await supabase.auth.oauth.approveAuthorization(authorizationId, {
                skipBrowserRedirect: true,
              });
              if (res?.error) {
                throw res.error;
              }
              sessionStorage.removeItem(PENDING_AUTH_ID_KEY);
              const targetUrl = res?.data?.redirect_url;
              if (targetUrl) {
                showRedirectingView(
                  '연결이 승인되었습니다',
                  `${clientName} 앱으로 인증 코드를 전달합니다.`,
                  targetUrl
                );
              } else {
                setView(
                  root,
                  el('h1', { className: 'card-title' }, '연결이 승인되었습니다'),
                  el(
                    'div',
                    { className: 'notice notice-success' },
                    '승인이 완료되었습니다. 이 창을 닫고 원래 앱으로 돌아가 주세요.'
                  )
                );
              }
            } catch (err) {
              busyAction = false;
              approveBtn.disabled = false;
              denyBtn.disabled = false;
              approveBtn.textContent = '승인 (연결 허용)';
              errorBox.replaceChildren(
                el('div', { className: 'notice notice-error', role: 'alert' }, formatKoreanAuthError(err))
              );
            }
          },
        },
        '승인 (연결 허용)'
      );

      const denyBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-danger-outline',
          onClick: async () => {
            if (busyAction) return;
            busyAction = true;
            errorBox.replaceChildren();
            approveBtn.disabled = true;
            denyBtn.disabled = true;
            denyBtn.textContent = '거부 처리 중...';

            try {
              const res = await supabase.auth.oauth.denyAuthorization(authorizationId, {
                skipBrowserRedirect: true,
              });
              if (res?.error) {
                throw res.error;
              }
              sessionStorage.removeItem(PENDING_AUTH_ID_KEY);
              const targetUrl = res?.data?.redirect_url;
              if (targetUrl) {
                showRedirectingView(
                  '요청을 거부했습니다',
                  `${clientName} 앱에 거부 결과를 전달하고 돌아갑니다.`,
                  targetUrl
                );
              } else {
                setView(
                  root,
                  el('h1', { className: 'card-title' }, '요청을 거부했습니다'),
                  el(
                    'div',
                    { className: 'notice notice-info' },
                    '연결 요청이 거부되었습니다. 이 창을 닫으셔도 됩니다.'
                  ),
                  el(
                    'div',
                    { className: 'actions-stack' },
                    el('a', { className: 'btn btn-secondary', href: `${BASE_PATH}/` }, '메인 페이지로 이동')
                  )
                );
              }
            } catch (err) {
              busyAction = false;
              approveBtn.disabled = false;
              denyBtn.disabled = false;
              denyBtn.textContent = '거부';
              errorBox.replaceChildren(
                el('div', { className: 'notice notice-error', role: 'alert' }, formatKoreanAuthError(err))
              );
            }
          },
        },
        '거부'
      );

      const switchAccountBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn-link',
          onClick: async () => {
            await supabase.auth.signOut();
            await renderConsentFlow();
          },
        },
        '로그아웃'
      );

      setView(
        root,
        el('h1', { className: 'card-title' }, '앱 연결 승인 요청'),
        el(
          'p',
          { className: 'card-subtitle' },
          `${clientName} 앱이 럭키 비서실 계정에 연결하려고 합니다. 아래 요청 정보를 확인한 뒤 승인 여부를 선택해 주세요.`
        ),
        el(
          'div',
          { className: 'status-row' },
          el(
            'div',
            { className: 'status-user' },
            el('div', { className: 'status-label' }, '로그인된 소유자'),
            el('div', { className: 'status-email' }, userEmail)
          ),
          switchAccountBtn
        ),
        errorBox,
        el(
          'div',
          { className: 'detail-list' },
          el(
            'div',
            { className: 'detail-item' },
            el('div', { className: 'detail-label' }, '요청 앱 이름'),
            el('div', { className: 'detail-value' }, clientName)
          ),
          buildCopyableDetail({
            label: 'OAuth Client ID',
            value: clientId,
            mono: true,
            hint: '클라이언트 권한 등록(principals) 시 이 값을 복사해 사용할 수 있습니다.',
          }),
          buildCopyableDetail({
            label: '사용자 UUID (sub)',
            value: userId,
            mono: true,
          }),
          buildCopyableDetail({
            label: 'Redirect URI',
            value: redirectUri,
            mono: true,
          }),
          el(
            'div',
            { className: 'detail-item' },
            el('div', { className: 'detail-label' }, '요청 권한 (Scopes)'),
            scopeContent
          )
        ),
        el('div', { className: 'actions-stack' }, approveBtn, denyBtn)
      );
    } catch (err) {
      setView(
        root,
        el('h1', { className: 'card-title' }, '승인 화면 오류'),
        el('div', { className: 'notice notice-error' }, formatKoreanAuthError(err)),
        el(
          'div',
          { className: 'actions-stack' },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary',
              onClick: () => loadConsentDetails(session),
            },
            '다시 시도'
          ),
          el('a', { className: 'btn btn-secondary', href: `${BASE_PATH}/` }, '메인 페이지로 이동')
        )
      );
    }
  }

  async function renderConsentFlow() {
    setView(root, buildLoadingView('로그인 상태를 확인하는 중입니다...'));

    const { data, error } = await supabase.auth.getSession();
    if (error) {
      setView(
        root,
        el('h1', { className: 'card-title' }, '세션 확인 오류'),
        el('div', { className: 'notice notice-error' }, formatKoreanAuthError(error))
      );
      return;
    }

    const session = data?.session || null;

    if (!session) {
      if (!authorizationId) {
        showMissingAuthId(null);
        return;
      }
      const consentReturnUrl = `${window.location.origin}${BASE_PATH}/oauth/consent?authorization_id=${encodeURIComponent(
        authorizationId
      )}`;
      setView(
        root,
        buildSignInCard({
          title: '소유자 로그인',
          subtitle: '앱 연결 요청을 검토하고 승인하려면 럭키 비서실 소유자 계정으로 로그인해 주세요.',
          redirectUrlForOtp: consentReturnUrl,
          onSignedIn: async (newSession) => {
            await loadConsentDetails(newSession);
          },
        })
      );
      return;
    }

    await loadConsentDetails(session);
  }

  await renderConsentFlow();
}

function bootstrap() {
  const root = document.getElementById('app');
  if (!root) return;
  const pageType = document.body.dataset.page || 'landing';
  if (pageType === 'consent') {
    initConsentPage(root);
  } else {
    initLandingPage(root);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
