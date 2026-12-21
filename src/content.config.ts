import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    date: z.coerce.date(),
    category: z.enum(['swe', 'ml', 'applied-math', 'systems']),
    stack: z.array(z.string()),
    repoUrl: z.string().url().optional(),
    liveUrl: z.string().url().optional(),
    featured: z.boolean().default(false),
    status: z.enum(['shipped', 'in-progress', 'archived']).default('shipped'),
  }),
});

const research = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/research' }),
  schema: z.object({
    title: z.string(),
    affiliation: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    pdfUrl: z.string().url().optional(),
    codeUrl: z.string().url().optional(),
    status: z.enum(['active', 'completed']).default('active'),
  }),
});

const writing = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/writing' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    category: z.enum([
      'engineering',
      'ml-theory',
      'math-notes',
      'project-postmortem',
      'essays',
      'life',
    ]),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

const photos = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/photos' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string().optional(),
      group: z.string().optional(),
      date: z.coerce.date().optional(),
      location: z.string().optional(),
      cover: image().optional(),
      draft: z.boolean().default(false),
      photos: z
        .array(
          z.object({
            src: image(),
            alt: z.string(),
            caption: z.string().optional(),
            location: z.string().optional(),
            date: z.string().optional(),
          })
        )
        .default([]),
    }),
});

export const collections = { projects, research, writing, photos };