<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowLeft, ArrowRight, X } from '@lucide/vue'
import type { Study } from './studies'
const props = defineProps<{ study: Study }>()
const images = props.study.references!.images
const src = (file: string) => '/studies/' + props.study.id + '/' + file
const dialog = ref<HTMLDialogElement>(),
  at = ref(0),
  open = ref(false)
const shown = computed(() => images[at.value])
const step = (by: number) => (at.value = (at.value + by + images.length) % images.length)
async function show(i: number) {
  at.value = i
  open.value = true
  await nextTick()
  dialog.value?.showModal()
}
</script>
<template>
  <div class="references">
    <h3>{{ study.references!.title }}</h3>
    <p>{{ study.references!.note }}</p>
    <div class="reel">
      <button v-for="(image, i) in images" :key="image.file" @click="show(i)">
        <img :src="src(image.file)" :alt="image.alt" width="1280" height="720" loading="lazy" />
      </button>
    </div>
    <dialog
      ref="dialog"
      aria-label="Reference picture"
      @close="open = false"
      @click.self="dialog?.close()"
      @keydown.left.prevent="step(-1)"
      @keydown.right.prevent="step(1)"
    >
      <template v-if="open">
        <img :src="src(shown.file)" :alt="shown.alt" width="1280" height="720" />
        <div class="toolbar">
          <button class="btn" aria-label="Previous picture" @click="step(-1)"><ArrowLeft /></button>
          <button class="btn" aria-label="Next picture" @click="step(1)"><ArrowRight /></button>
          <span class="mono">{{ at + 1 }} / {{ images.length }}</span>
          <button class="btn" @click="dialog?.close()"><X /> Close</button>
        </div>
      </template>
    </dialog>
  </div>
</template>
