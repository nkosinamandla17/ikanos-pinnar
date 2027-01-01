import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/kit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import RangeField from "@/components/RangeField";
import { usePrices } from "@/hooks/use-prices";
import { planCost } from "@/lib/bill";
import { money, statusOf, type Project } from "@/lib/plan";

interface ProjectDialogProps {
  project: Project;
  isNew: boolean;
  onSave: (project: Project) => void;
  onClose: () => void;
}

const ProjectDialog = ({ project, isNew, onSave, onClose }: ProjectDialogProps) => {
  const [own] = usePrices();
  const [name, setName] = useState(project.name);
  const [location, setLocation] = useState(project.location);
  const [budget, setBudget] = useState(String(project.budget));
  const [progress, setProgress] = useState(project.progress);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({ ...project, name: name.trim(), location: location.trim(), budget: Number(budget), progress });
  };

  return (
    <Modal title={isNew ? "Save as project" : "Edit project"} note={`The estimate for this plan is ${money(planCost(project.plan, own))}.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="project-name">Name</Label>
          <Input id="project-name" className="h-11 text-base" value={name} onChange={(e) => setName(e.target.value)} required pattern=".*\S.*" title="Enter a name" maxLength={80} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="project-location">Location (optional)</Label>
          <Input id="project-location" className="h-11 text-base" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="project-budget">Budget ($)</Label>
          <Input id="project-budget" className="h-11 text-base" type="number" min={0} step="any" required value={budget} onChange={(e) => setBudget(e.target.value)} />
        </div>
        <RangeField id="project-progress" label="Progress" value={progress} min={0} max={100} step={5} display={`${progress}%, ${statusOf(progress).toLowerCase()}`} onChange={setProgress} />
        <div className="actions">
          <Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button>
          <Button type="submit" className="h-11">{isNew ? "Save project" : "Save changes"}</Button>
        </div>
      </form>
    </Modal>
  );
};

export default ProjectDialog;
