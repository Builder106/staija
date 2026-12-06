<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import Body from '../../../components/ui/Body.vue';
import Container from '../../../components/ui/Container.vue';
import Section from '../../../components/ui/Section.vue';
import UiButton from '../../../components/ui/UiButton.vue';
import UiCard from '../../../components/ui/UiCard.vue';
import UiSelect from '../../../components/ui/UiSelect.vue';
import { useAuth } from '../../../composables/useAuth';
import { CohortService, scheduleSession } from '../../../services/learn';
import type { Cohort } from '../../../services/types';

const router = useRouter();
const { user } = useAuth();

const cohorts = ref<Cohort[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);

const form = ref({
  cohortId: '',
  title: '',
  description: '',
  startsAt: '',
  endsAt: '',
  meetingUrl: '',
  meetingProvider: 'zoom' as 'zoom' | 'meet' | 'other',
});
const submitting = ref(false);

const canSubmit = computed(
  () =>
    form.value.cohortId &&
    form.value.title.trim() &&
    form.value.startsAt &&
    form.value.endsAt &&
    form.value.meetingUrl.trim(),
);

async function load() {
  if (!user.value) return;
  loading.value = true;
  try {
    const all = await CohortService.listAllCohorts();
    cohorts.value = all.filter(
      (c) => (c.mentorPool ?? []).includes(user.value!.uid) && c.status !== 'completed',
    );
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load cohorts.';
  } finally {
    loading.value = false;
  }
}

async function submit() {
  if (!canSubmit.value || submitting.value) return;
  submitting.value = true;
  error.value = null;
  try {
    const result = await scheduleSession({
      cohortId: form.value.cohortId,
      title: form.value.title.trim(),
      description: form.value.description.trim() || undefined,
      startsAt: new Date(form.value.startsAt).toISOString(),
      endsAt: new Date(form.value.endsAt).toISOString(),
      meetingUrl: form.value.meetingUrl.trim(),
      meetingProvider: form.value.meetingProvider,
    });
    router.push({ name: 'learn-session', params: { id: result.sessionId } });
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Could not schedule.';
  } finally {
    submitting.value = false;
  }
}

onMounted(load);
watch(user, (nextUser, prevUser) => {
  if (nextUser && !prevUser) void load();
});
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-2xl">
        <RouterLink
          to="/mentor"
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" /> Mentor portal
        </RouterLink>
        <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
          Schedule a live session
        </h1>
        <Body class="text-ink/75">
          Set up a Zoom or Google Meet call for one of your cohorts. Students will see it on their
          course page immediately.
        </Body>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="max-w-2xl">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <UiCard v-else-if="cohorts.length === 0" class="p-6 bg-surface">
          <Body class="text-ink/75 text-sm">
            You're not currently a mentor on any active or planned cohort. Ask staff to add you to a
            cohort's mentor pool first.
          </Body>
        </UiCard>

        <UiCard v-else class="p-6 md:p-10 bg-surface">
          <form class="flex flex-col gap-5" @submit.prevent="submit">
            <div class="flex flex-col gap-2">
              <label for="schedule-cohort" class="text-sm font-medium text-ink">Cohort</label>
              <UiSelect
                id="schedule-cohort"
                v-model="form.cohortId"
                placeholder="Select a cohort…"
                :options="
                  cohorts.map((c) => ({
                    value: c.id ?? '',
                    label: `${c.name || c.courseSlug} (${c.program.replace('_', ' ')})`,
                  }))
                "
              />
            </div>

            <div class="flex flex-col gap-2">
              <label for="session-title" class="text-sm font-medium text-ink">Title</label>
              <input
                id="session-title"
                v-model="form.title"
                name="title"
                type="text"
                required
                placeholder="e.g. Week 3 data walkthrough"
                class="w-full min-h-11 px-4 py-2.5 rounded-xl border hairline-ink bg-paper text-sm text-ink focus:border-brand-violet focus-ring-brand"
              />
            </div>

            <div class="flex flex-col gap-2">
              <label for="session-description" class="text-sm font-medium text-ink">
                Description <span class="text-ink/50 font-normal">(optional)</span>
              </label>
              <textarea
                id="session-description"
                v-model="form.description"
                name="description"
                rows="3"
                placeholder="What will you cover?"
                class="w-full px-4 py-2.5 rounded-xl border hairline-ink bg-paper text-sm text-ink focus:border-brand-violet focus-ring-brand resize-y"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="flex flex-col gap-2">
                <label for="session-starts-at" class="text-sm font-medium text-ink">Starts</label>
                <input
                  id="session-starts-at"
                  v-model="form.startsAt"
                  name="startsAt"
                  type="datetime-local"
                  required
                  class="w-full min-h-11 px-4 py-2.5 rounded-xl border hairline-ink bg-paper text-sm text-ink focus:border-brand-violet focus-ring-brand"
                />
              </div>
              <div class="flex flex-col gap-2">
                <label for="session-ends-at" class="text-sm font-medium text-ink">Ends</label>
                <input
                  id="session-ends-at"
                  v-model="form.endsAt"
                  name="endsAt"
                  type="datetime-local"
                  required
                  class="w-full min-h-11 px-4 py-2.5 rounded-xl border hairline-ink bg-paper text-sm text-ink focus:border-brand-violet focus-ring-brand"
                />
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <label for="session-meeting-url" class="text-sm font-medium text-ink">
                Meeting URL
              </label>
              <input
                id="session-meeting-url"
                v-model="form.meetingUrl"
                name="meetingUrl"
                type="url"
                required
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="https://zoom.us/j/… or https://meet.google.com/…"
                class="w-full min-h-11 px-4 py-2.5 rounded-xl border hairline-ink bg-paper text-sm text-ink focus:border-brand-violet focus-ring-brand"
              />
            </div>

            <div class="flex flex-col gap-2">
              <label for="schedule-provider" class="text-sm font-medium text-ink">Provider</label>
              <UiSelect
                id="schedule-provider"
                v-model="form.meetingProvider"
                :options="[
                  { value: 'zoom', label: 'Zoom' },
                  { value: 'meet', label: 'Google Meet' },
                  { value: 'other', label: 'Other' },
                ]"
              />
            </div>

            <p v-if="error" class="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {{ error }}
            </p>

            <UiButton type="submit" variant="primary" :disabled="!canSubmit || submitting">
              <Icon
                v-if="submitting"
                icon="lucide:loader-2"
                width="14"
                class="animate-spin mr-1.5"
              />
              <Icon v-else icon="lucide:calendar-plus" width="14" class="mr-1.5" />
              {{ submitting ? 'Scheduling…' : 'Schedule session' }}
            </UiButton>
          </form>
        </UiCard>
      </Container>
    </Section>
  </div>
</template>
