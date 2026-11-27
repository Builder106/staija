<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { primeProfileCache } from '../router';
import { AuthService, toFriendlyAuthMessage } from '../services/auth';
import { postLoginRoute } from '../services/postLoginRedirect';
import type { UserRole } from '../services/types';

const router = useRouter();
const route = useRoute();
const email = ref('');
const password = ref('');
const submitting = ref(false);
const error = ref<string | null>(null);
const resetSent = ref(false);

function redirectAfterAuth(uid: string, role: UserRole | null) {
  primeProfileCache(uid, role);
  const redirect = route.query.redirect as string | undefined;
  if (redirect) return router.push(redirect);
  router.push(postLoginRoute(role));
}

async function onSubmit(e: Event) {
  e.preventDefault();
  error.value = null;
  submitting.value = true;
  try {
    const { credential, role } = await AuthService.signIn(email.value, password.value);
    redirectAfterAuth(credential.user.uid, role);
  } catch (err) {
    error.value = toFriendlyAuthMessage(err, 'Sign in failed');
  } finally {
    submitting.value = false;
  }
}

async function onGoogle() {
  error.value = null;
  submitting.value = true;
  try {
    const { credential, role } = await AuthService.signInWithGoogle();
    redirectAfterAuth(credential.user.uid, role);
  } catch (err) {
    error.value = toFriendlyAuthMessage(err, 'Google sign in failed');
  } finally {
    submitting.value = false;
  }
}

async function onReset() {
  error.value = null;
  resetSent.value = false;
  if (!email.value) {
    error.value = 'Enter your email address first, then ask for a reset link.';
    return;
  }
  try {
    await AuthService.resetPassword(email.value);
    resetSent.value = true;
  } catch (err) {
    error.value = toFriendlyAuthMessage(err, 'Could not send a reset link');
  }
}
</script>

<template>
  <div class="auth">
    <h1 class="field-display">Sign in</h1>
    <p class="field-lede">For applicants, scholars, mentors and staff.</p>

    <form class="field-form" @submit="onSubmit">
      <label class="field-label">
        Email address
        <input v-model="email" class="field-input" type="email" required autocomplete="email" />
      </label>
      <label class="field-label">
        Password
        <input
          v-model="password"
          class="field-input"
          type="password"
          required
          autocomplete="current-password"
        />
      </label>
      <p v-if="error" class="field-error" role="alert">{{ error }}</p>
      <p v-if="resetSent" class="field-meta" role="status">
        If that address has an account, a reset link is on its way.
      </p>
      <p class="row">
        <button type="submit" class="field-action" :disabled="submitting">
          {{ submitting ? 'Signing in' : 'Sign in' }}
        </button>
        <button type="button" class="link-button thread-link" @click="onReset">
          Forgot your password?
        </button>
      </p>
    </form>

    <p class="alt">
      <button type="button" class="field-action is-quiet" :disabled="submitting" @click="onGoogle">
        Continue with Google
      </button>
    </p>
    <p class="field-meta">
      New here? <RouterLink to="/signup" class="thread-link">Create an account</RouterLink>
    </p>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | sign in */
.auth {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
  margin: 0.25rem 0 0;
}
.alt {
  margin: 2rem 0 0.75rem;
}
.link-button {
  all: unset;
  cursor: pointer;
  background: linear-gradient(var(--f-stepup), var(--f-stepup)) left bottom / 0% 2px no-repeat;
  transition: background-size 0.45s var(--f-ease);
}
.link-button:hover,
.link-button:focus-visible {
  background-size: 100% 2px;
}
.link-button:focus-visible {
  outline: 2px solid var(--f-stepup);
  outline-offset: 3px;
}
</style>
