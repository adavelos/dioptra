<script setup>
/* Committed cost as a share of revenue, with the margin beneath it. */
import { Store, money, pct } from '../ui.js';
const props = defineProps({ pos: { type: Object, required: true } });
const b = () => Store.band(props.pos.marginPct);
</script>

<template>
  <div class="mbar">
    <div class="mbar-track"><div class="mbar-fill" :class="b()" :style="{ width: pos.use.toFixed(1) + '%' }"></div></div>
    <div class="mbar-meta"><span :class="'v-' + b()">{{ money(pos.margin) }}</span><span class="pct">{{ pct(pos.marginPct) }}</span></div>
  </div>
</template>
