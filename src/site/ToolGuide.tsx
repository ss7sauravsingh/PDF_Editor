import { toolGuides, type GuideTool } from './toolGuides'

export function ToolGuide({ tool }: { tool: GuideTool }) {
  const guide = toolGuides[tool]
  const content = <>
    <h2 id={`${tool}-guide`}>{guide.howTo}</h2>
    <ol>{guide.steps.map(step => <li key={step}>{step}</li>)}</ol>
    {guide.questions.map(({ title, answer }) => <div className="tool-guide-answer" key={title}>
      <h3>{title}</h3>
      <p>{answer}</p>
    </div>)}
    {guide.related.length > 0 && <nav aria-label="Related PDF tools">
      {guide.related.map(slug => <a href={`../${slug}/`} key={slug}>{toolGuides[slug].title}</a>)}
    </nav>}
  </>

  return tool === 'edit-pdf' || tool === 'sign-pdf'
    ? <details className="tool-guide"><summary>{tool === 'sign-pdf' ? 'Signing guide' : 'Editing and signing guide'}</summary>{content}</details>
    : <section className="tool-guide" aria-labelledby={`${tool}-guide`}>{content}</section>
}
