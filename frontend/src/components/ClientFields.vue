<script setup>
/* The client fields, shared by the client form and the new-client box inside
   the project form (there under the `nc_` prefix, and disabled when hidden).
   Bound with v-model to the form's own object: a plain :value would be put
   back to its initial text every time the form re-renders. */
import { T } from '../ui.js';
defineProps({
  model: { type: Object, required: true },
  prefix: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  required: { type: Boolean, default: true }
});
</script>

<template>
  <div class="field wide"><input :name="prefix + 'name'" :placeholder="T('phName')" v-model="model.name" :required="required" :disabled="disabled"></div>
  <div class="field wide"><input :name="prefix + 'address'" :placeholder="T('phAddress')" v-model="model.address" :disabled="disabled"></div>
  <div class="field"><input :name="prefix + 'phone'" :placeholder="T('phPhone')" v-model="model.phone" :disabled="disabled"></div>
  <div class="field"><input type="email" :name="prefix + 'email'" :placeholder="T('phEmail')" v-model="model.email" :disabled="disabled"></div>
  <div class="field"><input :name="prefix + 'afm'" :placeholder="T('phVat')" v-model="model.afm" :disabled="disabled"></div>
  <div class="field"><input :name="prefix + 'doy'" list="dlTaxOffices" :placeholder="T('phTaxOffice')" v-model="model.doy" :disabled="disabled"></div>
</template>
