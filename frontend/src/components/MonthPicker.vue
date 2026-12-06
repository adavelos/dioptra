<script setup>
/* A YYYY-MM value picked from a year stepper and a month grid. The value is
   posted under `name` through a hidden input, like any other form field. */
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { Store, T } from '../ui.js';

const props = defineProps({ name: { type: String, required: true }, id: { type: String, required: true } });
const model = defineModel({ type: String, default: '' });
const openPop = ref(false);
const up = ref(false);
const year = ref(new Date().getFullYear());
const root = ref(null);
const pop = ref(null);
const now = new Date();

async function toggle() {
  if (openPop.value) return close();
  year.value = model.value ? Number(model.value.split('-')[0]) : now.getFullYear();
  openPop.value = true;
  await nextTick();
  /* flip upward when the field sits low in the dialog */
  const card = root.value.closest('.modal-card');
  if (card && pop.value) up.value = pop.value.getBoundingClientRect().bottom > card.getBoundingClientRect().bottom - 8;
}
function close() { openPop.value = false; up.value = false; }
function pick(v) { model.value = v; close(); }
const val = i => `${year.value}-${String(i + 1).padStart(2, '0')}`;

/* Click outside closes; Escape closes the picker before it closes the dialog. */
const outside = e => { if (root.value && !root.value.contains(e.target)) close(); };
const esc = e => { if (e.key === 'Escape' && openPop.value) { e.stopPropagation(); close(); } };
onMounted(() => { document.addEventListener('mousedown', outside); document.addEventListener('keydown', esc, true); });
onBeforeUnmount(() => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc, true); });
</script>

<template>
  <div class="mpick" ref="root">
    <input type="hidden" :name="props.name" :id="props.id" :value="model">
    <button type="button" class="mpick-btn" :aria-expanded="String(openPop)" aria-haspopup="dialog" @click="toggle">
      <span :class="model ? '' : 'ph'">{{ model ? Store.monthLabel(model) : T('phChooseMonth') }}</span>
      <span class="cal" aria-hidden="true">▦</span>
    </button>
    <div class="mpick-pop" :class="{ up }" ref="pop" role="dialog" :aria-label="T('ariaChooseMonthYear')" :hidden="!openPop">
      <div class="mpick-head">
        <button type="button" class="mpick-nav" :aria-label="T('ariaPrevYear')" @click="year--">‹</button>
        <span class="yr">{{ year }}</span>
        <button type="button" class="mpick-nav" :aria-label="T('ariaNextYear')" @click="year++">›</button>
      </div>
      <div class="mpick-grid">
        <button type="button" v-for="(m, i) in Store.months()" :key="i"
                :class="{ now: year === now.getFullYear() && i === now.getMonth() }"
                :aria-pressed="String(val(i) === model)" @click="pick(val(i))">{{ m }}</button>
      </div>
      <div class="mpick-foot"><button type="button" @click="pick('')">{{ T('btnClear') }}</button></div>
    </div>
  </div>
</template>
