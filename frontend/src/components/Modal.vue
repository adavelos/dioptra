<script setup>
/* Shows the dialog ui.modal names, with its props. One dialog at a time:
   opening another replaces it, as the desktop build's single modal did. */
import { computed } from 'vue';
import { ui } from '../ui.js';
import ProjectDetails from '../modals/ProjectDetails.vue';
import ClientDetails from '../modals/ClientDetails.vue';
import PartnerDetails from '../modals/PartnerDetails.vue';
import ClientForm from '../modals/ClientForm.vue';
import PartnerForm from '../modals/PartnerForm.vue';
import ProjectForm from '../modals/ProjectForm.vue';
import CommitmentForm from '../modals/CommitmentForm.vue';
import EntryForm from '../modals/EntryForm.vue';
import FeedbackForm from '../modals/FeedbackForm.vue';

const KINDS = {
  project: ProjectDetails, client: ClientDetails, partner: PartnerDetails,
  clientForm: ClientForm, partnerForm: PartnerForm, projectForm: ProjectForm,
  commitmentForm: CommitmentForm, entryForm: EntryForm, feedback: FeedbackForm
};
const current = computed(() => ui.modal && KINDS[ui.modal.kind]);
/* A new key per opening, so a form reopened for another record starts fresh. */
let opened = 0;
const key = computed(() => ui.modal ? `${ui.modal.kind}:${JSON.stringify(ui.modal.props)}:${++opened}` : '');
</script>

<template>
  <component v-if="current" :is="current" v-bind="ui.modal.props" :key="key" />
</template>
