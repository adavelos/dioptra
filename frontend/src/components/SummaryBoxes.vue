<script setup>
import { T, money2 } from '../ui.js';
defineProps({ totals: { type: Object, required: true }, label: { type: String, required: true } });
</script>

<template>
  <div class="summary">
    <div class="box"><span class="lbl">{{ T('boxInvoiceDebits') }}</span><span class="v">{{ money2(totals.invDr) }}</span></div>
    <div class="box"><span class="lbl">{{ T('boxInvoiceCredits') }}</span><span class="v">{{ money2(totals.invCr) }}</span></div>
    <div class="box"><span class="lbl">{{ T('boxCashDebits') }}</span><span class="v">{{ money2(totals.cashDr) }}</span></div>
    <div class="box total"><span class="lbl">{{ label }}</span><span class="v">{{ money2(totals.total) }}</span></div>
  </div>
</template>
