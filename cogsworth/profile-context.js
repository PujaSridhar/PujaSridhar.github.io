// A short profile of Puja that api/chat.js always puts in front of the retrieved chunks, so a broad question
// like "Who is Puja?" is answered from her own summary rather than from whichever chunks Pinecone happens to
// return (it used to answer with her spoken languages and a certificate). Built from portfolio-data.js, so it
// stays current on every deploy without re-running the Pinecone indexing script.
export function buildProfileContext(data) {
  const lines = [`About Puja Sridhar (her own words): ${data.about}`];

  if (data.education?.length) {
    lines.push(`Education: ${data.education.map((entry) => `${entry.degree}, ${entry.school} (${entry.details})`).join('; ')}.`);
  }
  if (data.experience?.length) {
    lines.push(`Experience: ${data.experience.map((entry) => `${entry.role} at ${entry.company} (${entry.period})`).join('; ')}.`);
  }
  const featured = (data.projects || []).filter((project) => project.featured);
  if (featured.length) {
    lines.push(
      `Featured projects: ${featured.map((project) => (project.tagline ? `${project.name} (${project.tagline})` : project.name)).join('; ')}.`
    );
  }
  return lines.join('\n');
}
