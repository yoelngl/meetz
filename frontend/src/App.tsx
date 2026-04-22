import { Button } from "@/components/ui/button";

export default function App() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-4">
        <h1 className="text-3xl font-bold">meetz</h1>
        <p className="text-muted-foreground">Frontend scaffold is live.</p>
        <Button>Let&apos;s go</Button>
      </div>
    </div>
  );
}
