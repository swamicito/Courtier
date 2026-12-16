'use client'
import type { ReactNode } from 'react'
import { Noir, type Bindings } from './Noir'
import type { Section, Item, Course } from './content'

export type HeritageInput = Omit<Bindings, 'href' | 'asset' | 'addItem' | 'inquiry'> & {
  links: Record<Section, string>
  media: Record<string, string>
  purchases: Record<string, ReactNode>
  questions: Record<string, ReactNode>
}

export function HeritageAdapter({ links, media, purchases, questions, ...props }: HeritageInput) {
  return (
    <Noir
      key={props.page}
      {...props}
      href={(p) => links[p] || links.home}
      asset={(id) => media[id] || ''}
      addItem={(i: Item) => purchases[i.id] ?? null}
      inquiry={(p: Course) => questions[p.id] ?? null}
    />
  )
}
