<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import { usePermissions } from '../composables/usePermissions';
import '../field/lms.css';

// Every non-globe page (LMS, mentor portal, account settings, applications,
// alumni, donor, admin) lives in the same deep-violet, faint-adire space as
// the equation redesign: no navbar, no footer, just quiet corner anchors.
const route = useRoute();
const router = useRouter();
const { isAuthenticated, signOut } = useAuth();
const { isAdmin, isStaff, isMentor, isStudent, isAlumni } = usePermissions();

const deskTarget = computed(() => {
  if (isAdmin.value) return { label: 'Admin', to: '/admin' };
  if (isStaff.value) return { label: 'Staff', to: '/staff' };
  if (isStudent.value) return { label: 'Learn', to: '/learn' };
  if (isMentor.value) return { label: 'Mentor', to: '/mentor' };
  if (isAlumni.value) return { label: 'Alumni', to: '/alumni' };
  return { label: 'Apply', to: '/applicant' };
});

const adminPrefix = computed(() => (isAdmin.value ? '/admin' : '/staff'));

async function handleSignOut() {
  await signOut();
  router.push('/');
}
</script>

<template>
  <div class="lms-site">
    <a href="#lms-main" class="lms-skip">Skip to content</a>

    <header class="lms-corners" aria-label="Workspace navigation">
      <div class="lms-corner-left">
        <RouterLink to="/" class="lms-wordmark lms-thread" aria-label="STAIJA home">
          STAIJA
        </RouterLink>
        <template v-if="isAuthenticated">
          <span class="lms-sep" aria-hidden="true">/</span>
          <RouterLink
            :to="deskTarget.to"
            class="lms-corner-link lms-thread"
            :aria-current="route.path === deskTarget.to ? 'page' : undefined"
          >
            {{ deskTarget.label }}
          </RouterLink>
        </template>
      </div>

      <nav class="lms-corner-right" aria-label="Workspace links">
        <template v-if="isAuthenticated">
          <RouterLink
            v-if="isStudent"
            :to="{ name: 'learn-sessions' }"
            class="lms-corner-link lms-thread"
            :aria-current="route.path.startsWith('/learn/sessions') ? 'page' : undefined"
          >
            Sessions
          </RouterLink>
          <RouterLink
            v-if="isMentor"
            to="/mentor"
            class="lms-corner-link lms-thread"
            :aria-current="route.path === '/mentor' ? 'page' : undefined"
          >
            Students
          </RouterLink>
          <template v-if="isAdmin || isStaff">
            <RouterLink
              :to="`${adminPrefix}/content`"
              class="lms-corner-link lms-thread"
              :aria-current="route.path.includes('/content') ? 'page' : undefined"
            >
              Content
            </RouterLink>
            <RouterLink
              :to="`${adminPrefix}/cohorts`"
              class="lms-corner-link lms-thread"
              :aria-current="route.path.includes('/cohorts') ? 'page' : undefined"
            >
              Cohorts
            </RouterLink>
          </template>
          <RouterLink
            to="/account/settings"
            class="lms-corner-link lms-thread"
            :aria-current="route.path === '/account/settings' ? 'page' : undefined"
          >
            Settings
          </RouterLink>
          <button type="button" class="lms-corner-btn lms-thread" @click="handleSignOut">
            Sign out
          </button>
        </template>
        <template v-else>
          <RouterLink to="/index" class="lms-corner-link lms-thread">Index</RouterLink>
          <RouterLink to="/login" class="lms-corner-link lms-thread">Sign in</RouterLink>
        </template>
      </nav>
    </header>

    <main id="lms-main" class="lms-main" tabindex="-1">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.lms-skip {
  position: fixed;
  left: var(--l-gutter);
  top: -4rem;
  z-index: 60;
  padding: 0.6rem 1rem;
  background: var(--l-ink);
  color: var(--l-ground);
  font-weight: 600;
  text-decoration: none;
}
.lms-skip:focus {
  top: 0.75rem;
}

.lms-corners {
  position: relative;
  z-index: 10;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
  padding: calc(env(safe-area-inset-top, 0px) + 1.25rem) var(--l-gutter) 0;
}

.lms-corner-left,
.lms-corner-right {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.65rem 1.35rem;
}

.lms-wordmark {
  font-family: var(--l-display);
  font-size: 1.35rem;
  line-height: 1;
  color: var(--l-ink);
}

.lms-sep {
  color: var(--l-line-strong);
  font-family: var(--l-mono);
  font-size: 0.9rem;
}

.lms-corner-link,
.lms-corner-btn {
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--l-muted);
}

.lms-corner-link:hover,
.lms-corner-btn:hover,
.lms-corner-link[aria-current='page'] {
  color: var(--l-ink);
}

.lms-corner-btn {
  all: unset;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--l-muted);
  cursor: pointer;
  padding-bottom: 2px;
}

.lms-main {
  position: relative;
  z-index: 2;
  outline: none;
  padding: clamp(2.5rem, 2rem + 3vh, 4.5rem) var(--l-gutter) clamp(5rem, 4rem + 6vh, 8rem);
}
</style>
