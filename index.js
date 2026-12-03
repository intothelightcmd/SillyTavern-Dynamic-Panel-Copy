import { extractDynamicPanelSource, quickMayContainPanel } from './extractor.js';

const MODULE_NAME = 'dynamic_panel_copy';
const BUTTON_CLASS = 'dynamic-panel-copy-button';
const SETTINGS_ID = 'dynamic_panel_copy_settings';
const DEFAULT_SETTINGS = Object.freeze({ enabled: true });

let initialized = false;
let observer = null;
let refreshPending = false;

function context() {
  return SillyTavern.getContext();
}

function settings() {
  const { extensionSettings } = context();
  if (!extensionSettings[MODULE_NAME]) {
    extensionSettings[MODULE_NAME] = structuredClone(DEFAULT_SETTINGS);
  }
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (!Object.hasOwn(extensionSettings[MODULE_NAME], key)) {
      extensionSettings[MODULE_NAME][key] = value;
    }
  }
  return extensionSettings[MODULE_NAME];
}

function makeButton() {
  const button = document.createElement('div');
  button.className = `mes_button ${BUTTON_CLASS} fa-solid fa-spoon`;
  button.title = '동적 패널 코드 퍼담기';
  button.setAttribute('aria-label', '동적 패널 코드 퍼담기');
  button.setAttribute('role', 'button');
  button.setAttribute('tabindex', '0');
  return button;
}

function messageIdFromElement(messageElement) {
  const value = Number(messageElement?.getAttribute('mesid'));
  return Number.isInteger(value) ? value : -1;
}

function rawMessageForElement(messageElement) {
  const messageId = messageIdFromElement(messageElement);
  if (messageId < 0) return '';
  const message = context().chat?.[messageId];
  return typeof message?.mes === 'string' ? message.mes : '';
}

function ensureButton(messageElement) {
  const actions = messageElement.querySelector('.extraMesButtons');
  if (!actions) return;

  let button = actions.querySelector(`.${BUTTON_CLASS}`);
  const shouldShow = settings().enabled && quickMayContainPanel(rawMessageForElement(messageElement));

  if (!button && shouldShow) {
    button = makeButton();
    actions.prepend(button);
  }

  if (button) button.hidden = !shouldShow;
}

function refreshButtons() {
  refreshPending = false;
  document.querySelectorAll('#chat .mes').forEach(ensureButton);
}

function scheduleRefresh() {
  if (refreshPending) return;
  refreshPending = true;
  requestAnimationFrame(refreshButtons);
}

async function writeClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (error) {
      console.warn('[Scoop Dynamic Panel] Clipboard API failed; trying legacy copy.', error);
    }
  }

  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.setAttribute('readonly', '');
  textArea.style.position = 'fixed';
  textArea.style.opacity = '0';
  document.body.appendChild(textArea);
  textArea.select();
  const copied = document.execCommand('copy');
  textArea.remove();
  if (!copied) throw new Error('Clipboard copy failed');
}

function notify(kind, message) {
  const toaster = globalThis.toastr;
  if (toaster?.[kind]) toaster[kind](message);
}

async function copyPanelFromButton(button) {
  const messageElement = button.closest('.mes');
  const rawMessage = rawMessageForElement(messageElement);
  const result = extractDynamicPanelSource(rawMessage);

  if (!result.found) {
    notify('warning', '퍼담을 동적 패널 코드를 찾지 못했습니다.');
    return;
  }

  try {
    await writeClipboard(result.text);
    const suffix = result.fragments.length > 1 ? ` (${result.fragments.length}개)` : '';
    notify('success', `동적 패널 코드를 퍼담았습니다!${suffix}`);
  } catch (error) {
    console.error('[Scoop Dynamic Panel] Clipboard error:', error);
    notify('error', '동적 패널 코드를 퍼담지 못했습니다.');
  }
}

function handleButtonClick(event) {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest(`.${BUTTON_CLASS}`);
  if (!button) return;
  event.preventDefault();
  event.stopPropagation();
  void copyPanelFromButton(button);
}

function handleButtonKeydown(event) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest(`.${BUTTON_CLASS}`);
  if (!button) return;
  event.preventDefault();
  void copyPanelFromButton(button);
}

function injectSettings() {
  if (document.getElementById(SETTINGS_ID)) return;

  const wrapper = document.createElement('div');
  wrapper.id = SETTINGS_ID;
  wrapper.className = 'dynamic-panel-copy-settings';
  wrapper.innerHTML = `
    <div class="inline-drawer">
      <div class="inline-drawer-toggle inline-drawer-header">
        <b>🥄 Scoop Dynamic Panel</b>
        <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
      </div>
      <div class="inline-drawer-content">
        <label class="checkbox_label" for="dynamic_panel_copy_enabled">
          <input id="dynamic_panel_copy_enabled" type="checkbox">
          <span>메시지 액션에 동적 패널 퍼담기 버튼 표시</span>
        </label>
        <small>일반 채팅 내용은 제외하고 동적 패널의 HTML/CSS 원문만 클립보드에 퍼담습니다.</small>
      </div>
    </div>`;

  const target = document.querySelector('#extensions_settings2')
    ?? document.querySelector('#extensions_settings');
  if (!target) return;
  target.appendChild(wrapper);

  const checkbox = wrapper.querySelector('#dynamic_panel_copy_enabled');
  checkbox.checked = settings().enabled;
  checkbox.addEventListener('change', () => {
    settings().enabled = checkbox.checked;
    context().saveSettingsDebounced();
    scheduleRefresh();
  });
}

function startObserver() {
  const chat = document.querySelector('#chat');
  if (!chat || observer) return;
  observer = new MutationObserver(scheduleRefresh);
  observer.observe(chat, { childList: true, subtree: true });
}

async function init() {
  if (initialized) return;
  initialized = true;
  settings();
  injectSettings();
  document.addEventListener('click', handleButtonClick);
  document.addEventListener('keydown', handleButtonKeydown);
  startObserver();
  scheduleRefresh();
  console.info('[Scoop Dynamic Panel] Initialized');
}

jQuery(() => {
  void init();
});
