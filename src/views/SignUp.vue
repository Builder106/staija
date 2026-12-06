<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { primeProfileCache } from '../router';
import { AuthService, toFriendlyAuthMessage } from '../services/auth';
import { postLoginRoute } from '../services/postLoginRedirect';

const router = useRouter();
const firstName = ref('');
const lastName = ref('');
const email = ref('');
const password = ref('');
const showPassword = ref(false);
const submitting = ref(false);
const error = ref<string | null>(null);

const displayName = computed(() => [firstName.value, lastName.value].filter(Boolean).join(' '));

async function onSubmit(e: Event) {
  e.preventDefault();
  error.value = null;
  submitting.value = true;
  try {
    const cred = await AuthService.signUp(
      email.value,
      password.value,
      displayName.value || email.value,
    );
    // New sign-ups always land as applicant.
    primeProfileCache(cred.user.uid, 'applicant');
    router.push({ name: 'applicant-dashboard' });
  } catch (err) {
    error.value = toFriendlyAuthMessage(err, 'Sign up failed');
  } finally {
    submitting.value = false;
  }
}

async function onGoogle() {
  error.value = null;
  submitting.value = true;
  try {
    const { credential, role } = await AuthService.signInWithGoogle();
    primeProfileCache(credential.user.uid, role);
    router.push(postLoginRoute(role));
  } catch (err) {
    error.value = toFriendlyAuthMessage(err, 'Google sign up failed');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="auth">
    <h1 class="field-display">Create an account</h1>
    <p class="field-lede">
      An account lets you apply to a program, save your progress, and come back to it.
    </p>

    <form class="field-form" @submit="onSubmit">
      <div class="names">
        <label class="field-label">
          First name
          <input v-model="firstName" class="field-input" type="text" autocomplete="given-name" />
        </label>
        <label class="field-label">
          Last name
          <input v-model="lastName" class="field-input" type="text" autocomplete="family-name" />
        </label>
      </div>
      <label class="field-label">
        Email address
        <input v-model="email" class="field-input" type="email" required autocomplete="email" />
      </label>
      <label class="field-label">
        Password
        <span class="pw-wrap">
          <input
            v-model="password"
            class="field-input"
            :type="showPassword ? 'text' : 'password'"
            required
            minlength="6"
            autocomplete="new-password"
          />
          <button
            type="button"
            class="pw-toggle"
            :aria-pressed="showPassword"
            @click="showPassword = !showPassword"
          >
            {{ showPassword ? 'Hide' : 'Show' }}
          </button>
        </span>
      </label>
      <p v-if="error" class="field-error" role="alert">{{ error }}</p>
      <p class="row">
        <button type="submit" class="field-action" :disabled="submitting">
          {{ submitting ? 'Creating your account' : 'Create account' }}
        </button>
      </p>
    </form>

    <p class="alt">
      <button type="button" class="field-action is-quiet" :disabled="submitting" @click="onGoogle">
        Continue with Google
      </button>
    </p>
    <p class="field-meta">
      Already have an account? <RouterLink to="/login" class="thread-link">Sign in</RouterLink>
    </p>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | create an account */
.auth {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.pw-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.pw-wrap .field-input {
  padding-right: 3.5rem;
}
.pw-toggle {
  position: absolute;
  right: 0;
  min-height: 2.5rem;
  padding: 0 0.25rem;
  border: 0;
  background: none;
  color: var(--f-muted);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}
.pw-toggle:hover,
.pw-toggle:focus-visible {
  color: var(--f-stepup-text);
}
.names {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  gap: 1.1rem;
}
.row {
  margin: 0.25rem 0 0;
}
.alt {
  margin: 2rem 0 0.75rem;
}
</style>
