<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import { cases } from './studies'
</script>
<template>
  <RouterLink v-for="study in cases" :key="study.id" class="card case" :to="'/showcases/' + study.id">
    <div>
      <div class="eyebrow">{{ study.label }}</div>
      <h2>{{ study.title }}</h2>
      <p>{{ study.intro }}</p>
      <div class="mono">
        <div v-for="b in study.branches" :key="b.id">
          <b>{{ b.short }}</b
          >{{ new Set(study.models.filter((m) => m.branch === b.id).map((m) => m.version)).size }}
          versions
        </div>
      </div>
      <span class="textlink">Open showcase <ArrowRight /></span>
    </div>
    <div class="covers">
      <img
        v-for="id in study.branches?.map((b) => b.cover) ?? [study.default]"
        :key="id"
        :src="'/studies/' + study.id + '/' + id + '-card.webp'"
        alt=""
        width="1280"
        height="800"
      />
    </div>
  </RouterLink>
</template>
