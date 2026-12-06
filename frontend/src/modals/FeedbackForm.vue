<script setup>
/* The Feedback box: a message and up to five screenshots, pasted or chosen.
   The server records who sent it, their role, and the build they were using;
   the page adds the screen and the workspace. Triage happens outside the app
   (docs/feedback-process.md). */
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Api } from '../api.js';
import { T, attempt, closeModal, ui } from '../ui.js';
import ModalShell from '../components/ModalShell.vue';

const MAX = 5, MAX_MB = 5;
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const message = ref('');
const shots = ref([]);          // { url, contentType, data }
const fileInput = ref(null);
const sending = ref(false);

/* Where the user is: the screen, and the record open on it. */
function context() {
  const open = { commitments: ui.openProjectId, 'partner-commitments': ui.openPartnerId,
                 'client-ledgers': ui.openClientLedgerId, 'partner-ledgers': ui.openPartnerLedgerId }[ui.route];
  return `/${ui.route}${open ? '/' + open : ''}`;
}

function add(files) {
  for (const f of files) {
    if (shots.value.length >= MAX) { alert(T('feedbackTooMany', { n: MAX })); return; }
    if (!TYPES.includes(f.type) || f.size > MAX_MB * 1024 * 1024) { alert(T('feedbackNotImage', { mb: MAX_MB })); continue; }
    const r = new FileReader();
    r.onload = () => {
      const url = String(r.result);
      shots.value.push({ url, contentType: f.type, data: url.slice(url.indexOf(',') + 1) });
    };
    r.readAsDataURL(f);
  }
}
const onPaste = e => {
  const files = [...(e.clipboardData?.items || [])].filter(i => i.kind === 'file').map(i => i.getAsFile()).filter(Boolean);
  if (files.length) { e.preventDefault(); add(files); }
};
const onPick = e => { add([...e.target.files]); e.target.value = ''; };
onMounted(() => document.addEventListener('paste', onPaste));
onBeforeUnmount(() => document.removeEventListener('paste', onPaste));

async function send() {
  if (sending.value) return;
  sending.value = true;
  let answer;
  const ok = await attempt(async () => {
    answer = await Api.feedback({
      message: message.value, context: context(), mode: ui.mode,
      attachments: shots.value.map(s => ({ contentType: s.contentType, data: s.data }))
    });
  });
  sending.value = false;
  if (!ok) return;
  alert(T('feedbackSent', { id: answer.id }));
  closeModal();
}
</script>

<template>
  <ModalShell :title="T('titleFeedback')" :sub="T('subFeedback')">
    <form id="feedbackForm" class="fgrid" @submit.prevent="send">
      <div class="field wide"><textarea name="message" rows="6" v-model="message" :placeholder="T('phFeedback')" required></textarea></div>
      <div class="field wide"><span class="lbl">{{ T('lblScreenshots', { n: MAX }) }}</span>
        <div class="shots">
          <figure v-for="(s, i) in shots" :key="i" class="shot">
            <img :src="s.url" alt="">
            <button type="button" class="btn btn-sm" @click="shots.splice(i, 1)">{{ T('btnRemove') }}</button>
          </figure>
          <button type="button" class="btn" v-if="shots.length < MAX" @click="fileInput.click()">{{ T('btnChooseFiles') }}</button>
          <input type="file" ref="fileInput" id="feedbackFiles" :accept="TYPES.join(',')" multiple style="display:none" @change="onPick">
        </div></div>
      <div class="note">{{ T('signedInAs', { user: ui.me.user }) }} · {{ T('buildLabel', { build: ui.me.build }) }}</div>
      <div class="actions"><button type="button" class="btn" @click="closeModal">{{ T('btnCancel') }}</button>
        <button class="btn btn-primary" :disabled="sending">{{ T('btnSend') }}</button></div>
    </form>
  </ModalShell>
</template>
