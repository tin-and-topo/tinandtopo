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
    const { signal } = this.#blankCheck;
    const bind = () => {
      if (!input.form) return false;
      input.form.addEventListener('submit', (event) => this.#rejectBlankRequired(event), { signal });
      return true;
    };

    if (!bind()) {
      requestAnimationFrame(() => {
        if (this.isConnected) bind();
      });
    }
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
    if (!input) return;

    const text = input.value.trim();
    if (text) {
      input.value = text;
      input.setCustomValidity('');
      return;
    }

    input.value = '';
    input.setCustomValidity(input.dataset.requiredMessage || 'Enter text, not only spaces.');
    input.reportValidity();
    event.preventDefault();
  }

  #updateCharacterCount() {
    const { characterCount, textInput } = this.refs;
    const currentLength = textInput.value.length;
    const maxLength = textInput.maxLength;

    const template = characterCount.getAttribute('data-template');
    if (!template) return;

    const updatedText = template.replace('[current]', currentLength.toString()).replace('[max]', maxLength.toString());

    characterCount.textContent = updatedText;
  }
}

customElements.define('product-custom-property-component', ProductCustomProperty);
