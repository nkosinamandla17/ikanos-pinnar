import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import HouseModel from "@/components/HouseModel";
import { floorArea, money, statusOf, type Project } from "@/lib/plan";

interface ProjectsProps {
  projects: Project[];
  onAdd: () => void;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
  onOpen: (project: Project) => void;
}

const Projects = ({ projects, onAdd, onEdit, onDelete, onOpen }: ProjectsProps) => {
  const total = projects.reduce((sum, p) => sum + p.budget, 0);
  return (
    <section id="projects" aria-labelledby="projects-title" className="bg-background">
      <div className="wrap py-14 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 id="projects-title" className="font-display text-[clamp(2.25rem,4vw,3.25rem)] leading-none">Your projects</h2>
            <p className="mt-3 text-muted-foreground">
              {projects.length
                ? `${projects.length} ${projects.length === 1 ? "project" : "projects"}, ${money(total)} in total. Saved in this browser only.`
                : "Saved in this browser only."}
            </p>
          </div>
          <Button size="lg" className="px-5" onClick={onAdd}><Plus /> Add current plan</Button>
        </div>

        {projects.length === 0 ? (
          <p className="mt-8 rounded-lg bg-card p-8 text-lg">No projects yet. Set up a house in the planner, then add it here to track its budget and progress.</p>
        ) : (
          <ul className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <li key={p.id} className="flex flex-col overflow-hidden rounded-3xl bg-card">
                <div className="bg-[#c9cfd1] px-4 pt-4">
                  <HouseModel plan={p.plan} angle={325} label={`Model of ${p.name}`} className="h-56 w-full" />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="break-words font-display text-2xl leading-tight">{p.name}</h3>
                  {p.location && <p className="mt-1 flex items-center gap-1.5 text-muted-foreground"><MapPin className="h-4 w-4 shrink-0" aria-hidden />{p.location}</p>}
                  <p className="mt-3"><strong>{money(p.budget)}</strong> budget, {floorArea(p.plan).toLocaleString("en-US")} m²</p>
                  <div className="mb-5 mt-4">
                    <div className="mb-1.5 flex justify-between text-sm font-semibold"><span>{statusOf(p.progress)}</span><span className="tabular-nums">{p.progress}%</span></div>
                    <div className="h-3 bg-muted" role="progressbar" aria-label={`${p.name} progress`} aria-valuenow={p.progress} aria-valuemin={0} aria-valuemax={100}>
                      <div className="h-full bg-secondary" style={{ width: `${p.progress}%` }} />
                    </div>
                  </div>
                  <div className="mt-auto grid grid-cols-[1fr_auto_auto] gap-2">
                    <Button variant="outline" className="h-11" onClick={() => onOpen(p)}>Open in planner</Button>
                    <Button variant="outline" className="h-11 w-11 px-0" onClick={() => onEdit(p)} aria-label={`Edit ${p.name}`} title="Edit"><Pencil /></Button>
                    <Button variant="outline" className="h-11 w-11 px-0" onClick={() => onDelete(p)} aria-label={`Delete ${p.name}`} title="Delete"><Trash2 /></Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default Projects;
