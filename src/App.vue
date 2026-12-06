<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import FieldLayout from './field/FieldLayout.vue';
import LmsLayout from './layouts/LmsLayout.vue';

// Public pages live on the globe field; every authenticated and utility page
// uses the borderless Research Desk shell (no navbar or footer). Nothing
// renders until the first route resolves, so no layout flashes.
const route = useRoute();
const ready = computed(() => route.matched.length > 0);
const onField = computed(() => !!route.meta.field);
</script>

<template>
  <template v-if="ready">
    <FieldLayout v-if="onField" />
    <LmsLayout v-else />
  </template>
</template>
