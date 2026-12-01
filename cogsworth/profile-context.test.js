import { describe, expect, it } from 'vitest';
import { portfolioData } from '../portfolio-data.js';
import { buildProfileContext } from './profile-context.js';

describe('buildProfileContext', () => {
  const profile = buildProfileContext(portfolioData);

  it('leads with her own about text', () => {
    expect(profile.startsWith('About Puja Sridhar')).toBe(true);
    expect(profile).toContain(portfolioData.about.split('\n')[0]);
  });

  it('names her degrees, roles and featured projects', () => {
    for (const entry of portfolioData.education) expect(profile).toContain(entry.school);
    for (const entry of portfolioData.experience) expect(profile).toContain(entry.company);
    for (const project of portfolioData.projects.filter((p) => p.featured)) expect(profile).toContain(project.name);
  });

  it('leaves out languages and certifications, which used to crowd the intro', () => {
    for (const cert of portfolioData.certifications || []) {
      const name = typeof cert === 'string' ? cert : cert.name;
      if (name) expect(profile).not.toContain(name);
    }
  });
});
