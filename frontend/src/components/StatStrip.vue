<script setup>
/* A row of headline figures: label, value, a note beneath, an optional tone. */
defineProps({ items: { type: Array, required: true } });
</script>

<template>
  <section class="stats">
    <div class="stat" v-for="(i, n) in items" :key="n">
      <span class="lbl">{{ i.l }}</span>
      <span class="val" :class="i.tone ? 'v-' + i.tone : ''">{{ i.v }}</span>
      <span class="note">{{ i.n }}</span>
    </div>
  </section>
</template>
