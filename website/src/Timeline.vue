<script setup lang="ts">
import { computed, ref } from 'vue'
import { timeline, providers, label } from './studies'
const props = defineProps<{ limit?: number }>()
const provider = ref('')
// The short list shows one model per study.
const shown = computed(() =>
  props.limit
    ? timeline.filter(({ study, model }) => model.id === study.default).slice(0, props.limit)
    : timeline.filter(({ model }) => !provider.value || model.provider === provider.value),
)
const day = (made: string) =>
  new Date(made).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
const days = computed(() => {
  const groups: { day: string; items: typeof timeline }[] = []
  for (const item of shown.value) {
    const name = day(item.model.made)
    if (groups.at(-1)?.day !== name) groups.push({ day: name, items: [] })
    groups.at(-1)!.items.push(item)
  }
  return groups
})
const count = (id: string) => timeline.filter(({ model }) => model.provider === id).length
</script>
<template>
  <div v-if="!limit" class="filters">
    <button :aria-pressed="!provider" @click="provider = ''">All {{ timeline.length }}</button>
    <button
      v-for="(name, id) in providers"
      :key="id"
      :aria-pressed="provider === id"
      @click="provider = id"
    >
      {{ name }} {{ count(id) }}
    </button>
  </div>
  <div class="timeline" :class="{ short: limit, single: provider }">
    <template v-for="group in days" :key="group.day">
      <h2 v-if="!limit" class="day">{{ group.day }}</h2>
      <RouterLink
        v-for="{ study, model } in group.items"
        :key="study.id + model.id"
        class="card moment"
        :class="model.provider"
        :to="'/showcases/' + study.id + '/' + model.id"
      >
        <img
          :src="'/studies/' + study.id + '/' + model.id + '-card.webp'"
          alt=""
          width="640"
          height="400"
          loading="lazy"
        />
        <span class="mono"
          ><b>{{ providers[model.provider] }}</b
          >{{ study.title }}{{ study.kind === 'revisions' ? ' / ' + label(model.id) : '' }}</span
        >
        <h3>{{ model.title }}</h3>
        <p>{{ model.triangles.toLocaleString('en-US') }} triangles</p>
      </RouterLink>
    </template>
  </div>
</template>
