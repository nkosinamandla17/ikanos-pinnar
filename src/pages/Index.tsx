import { useState } from "react";
import { toast } from "sonner";
import Directory from "@/components/Directory";
import Planner from "@/components/Planner";
import ProjectDialog from "@/components/ProjectDialog";
import Projects from "@/components/Projects";
import SiteView from "@/components/SiteView";
import { usePrices } from "@/hooks/use-prices";
import { useStored } from "@/hooks/use-stored";
import { planCost } from "@/lib/bill";
import { DEFAULT_PLAN, SAMPLE_PROJECTS, isPlan, isProjectList, type Plan, type Project } from "@/lib/plan";

const SECTIONS = [["#cost", "What it costs"], ["#site", "On your site"], ["#projects", "Projects"], ["#directory", "Builders, suppliers and agents"]];

/** Projects someone added before rates were per square metre. The old sample ones are left behind. */
const ownProjects = (): Project[] => {
  try {
    const old: unknown = JSON.parse(localStorage.getItem("ikainos-projects") ?? "[]");
    if (!isProjectList(old)) return [];
    return old.filter((p) => !p.id.startsWith("sample-")).map((p) => ({ ...p, plan: { ...p.plan, customRate: p.plan.customRate === null ? null : Math.round(p.plan.customRate * 10.7639) } }));
  } catch {
    return [];
  }
};

const goTo = (id: string) => document.getElementById(id)?.scrollIntoView();

const Index = () => {
  const [plan, setPlan] = useStored<Plan>("ikainos-plan-2", DEFAULT_PLAN, isPlan);
  const [projects, setProjects] = useStored<Project[]>("ikainos-projects-2", [...ownProjects(), ...SAMPLE_PROJECTS], isProjectList);
  const [own, setOwn] = usePrices();
  const [draft, setDraft] = useState<Project | null>(null);
  const isNew = !!draft && !projects.some((p) => p.id === draft.id);

  const startProject = () =>
    setDraft({ id: `p-${Date.now()}`, name: "", location: "", budget: Math.round(planCost(plan, own)), progress: 0, plan });

  const saveProject = (project: Project) => {
    setProjects((list) => (isNew ? [project, ...list] : list.map((p) => (p.id === project.id ? project : p))));
    setDraft(null);
    toast(`${project.name} saved.`, isNew ? { action: { label: "View", onClick: () => goTo("projects") } } : undefined);
  };

  const deleteProject = (project: Project) => {
    const index = projects.indexOf(project);
    setProjects((list) => list.filter((p) => p.id !== project.id));
    toast(`${project.name} deleted.`, {
      action: { label: "Undo", onClick: () => setProjects((list) => [...list.slice(0, index), project, ...list.slice(index)]) },
    });
  };

  const openProject = (project: Project) => {
    const previous = plan;
    setPlan(project.plan);
    goTo("planner");
    toast(`${project.name} opened in the planner.`, { action: { label: "Undo", onClick: () => setPlan(previous) } });
  };

  return (
    <>
      <nav aria-label="House planner" className="pb-2">
        <ul className="wrap flex overflow-x-auto">
          {SECTIONS.map(([href, label]) => <li key={href} className={href === "#directory" ? "max-lg:hidden" : "shrink-0"}><a href={href} className="mr-5 flex min-h-12 min-w-12 items-center whitespace-nowrap underline underline-offset-4 -outline-offset-2">{label}</a></li>)}
        </ul>
      </nav>
        <Planner plan={plan} onChange={setPlan} onSave={startProject} own={own} onOwn={setOwn} />
        <SiteView plan={plan} />
        <Projects projects={projects} onAdd={startProject} onEdit={setDraft} onDelete={deleteProject} onOpen={openProject} />
        {/* On a phone the directory has its own tab */}
        <div className="max-lg:hidden"><Directory /></div>
      {draft && <ProjectDialog key={draft.id} project={draft} isNew={isNew} onSave={saveProject} onClose={() => setDraft(null)} />}
    </>
  );
};

export default Index;
