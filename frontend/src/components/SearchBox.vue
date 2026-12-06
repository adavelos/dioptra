<script setup>
/* A search box bound to one of ui.q's keys, so the text survives a re-render. */
import { ui } from '../ui.js';
defineProps({ name: { type: String, required: true }, placeholder: { type: String, default: '' } });
</script>

<template>
  <div class="srch"><input :placeholder="placeholder" v-model="ui.q[name]"></div>
</template>
