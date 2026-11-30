// assets/product-custom-property.js
import { Component } from '@theme/component';

/**
 * @typedef {object} ProductCustomPropertyRefs
 * @property {HTMLInputElement | HTMLTextAreaElement} textInput - The text input.
 * @property {HTMLElement} characterCount - The character count element.
 */

/**
 * A custom element that manages product custom properties
 * @extends Component<ProductCustomPropertyRefs>
 */
class ProductCustomProperty extends Component {
  /** @type {AbortController | null} */
  #blankCheck = null;

  connectedCallback() {
    super.connectedCallback();
    const input = this.refs.textInput;
    if (!input?.required) return;

    this.#blankCheck = new AbortController();
    window.addEventListener('submit', (event) => this.#rejectBlankRequired(event), {
      capture: true,
      signal: this.#blankCheck.signal,
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#blankCheck?.abort();
    this.#blankCheck = null;
  }

  handleInput() {
    this.refs.textInput?.setCustomValidity('');
    this.#updateCharacterCount();
  }

  /**
   * @param {SubmitEvent} event
   */
  #rejectBlankRequired(event) {
    const input = this.refs.textInput;
    if (!input || event.target !== input.form) return;

    const text = input.value.trim();
    if (text) {
      if (input.value !== text) {
        input.value = text;
        this.#updateCharacterCount();
      }
      input.setCustomValidity('');
      return;
    }

    const alreadyStopped = event.defaultPrevented;
    input.value = '';
    this.#updateCharacterCount();
    input.setCustomValidity(input.dataset.requiredMessage || 'Enter text, not only spaces.');
    event.preventDefault();
    event.stopPropagation();
    if (!alreadyStopped) input.reportValidity();
  }

  #updateCharacterCount() {
    const { characterCount, textInput } = this.refs;
    if (!characterCount || !textInput) return;
    const currentLength = textInput.value.length;
    const maxLength = textInput.maxLength;

    const template = characterCount.getAttribute('data-template');
    if (!template) return;

    const updatedText = template.replace('[current]', currentLength.toString()).replace('[max]', maxLength.toString());

    characterCount.textContent = updatedText;
  }
}

customElements.define('product-custom-property-component', ProductCustomProperty);
