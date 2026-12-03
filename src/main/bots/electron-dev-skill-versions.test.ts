import { describe, expect, it } from 'vitest'
import { templatePackage } from './bot-template-create'
import { proposalCreateParams, templateProposal } from '../../shared/bots/bot-proposal'
import { botTemplate } from '../../shared/bots/bot-templates'

describe('synapse-lab-dev (and legacy adehone-dev) skills across app versions', () => {
  const template = botTemplate('synapse-lab-dev')!
  it('resolves legacy adehone-dev template alias to synapse-lab-dev', () => {
    expect(botTemplate('adehone-dev')).toEqual(template)
  })
  const installed = (skills: readonly string[]) =>
    templatePackage(template, skills)
      .files.map((file) => file.to)
      .filter((to) => to.endsWith('/SKILL.md'))

  it('installs the kept skills whichever side is older', () => {
    const sent = proposalCreateParams(templateProposal(template), 'claude', {
      templatePackages: true,
      skills: ['electron-planner', 'electron-architecture']
    }).fromTemplate!.skills

    // An older host keeps the names its own catalog has, and ignores the others.
    const olderHostCatalog = [
      'adehone-planner',
      'adehone-electron-architecture',
      'adehone-electron-security'
    ]
    expect(olderHostCatalog.filter((skill) => sent.includes(skill))).toEqual([
      'adehone-planner',
      'adehone-electron-architecture'
    ])
    // This host, asked by this client and by an older one.
    const expected = ['skills/electron-planner/SKILL.md', 'skills/electron-architecture/SKILL.md']
    expect(installed(sent)).toEqual(expected)
    expect(installed(['adehone-planner', 'adehone-electron-architecture'])).toEqual(expected)
  })
})
