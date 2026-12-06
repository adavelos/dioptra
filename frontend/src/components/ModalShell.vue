<script setup>
/* The dialog frame every details view and form sits in: title, subtitle,
   actions in the head (Close always last), the body below. */
import { T, closeModal } from '../ui.js';
defineProps({ title: { type: String, default: '' }, sub: { type: String, default: '' } });
</script>

<template>
  <div class="modal open" id="modal" role="dialog" aria-modal="true" @click.self="closeModal">
    <div class="modal-card">
      <div class="modal-head">
        <div><h3 id="modalTitle">{{ title }}</h3><p id="modalSub">{{ sub }}</p></div>
        <div class="hactions" id="modalActions">
          <slot name="actions" />
          <button class="btn btn-sm" @click="closeModal">{{ T('btnClose') }}</button>
        </div>
      </div>
      <div class="modal-body" id="modalBody"><slot /></div>
    </div>
  </div>
</template>
