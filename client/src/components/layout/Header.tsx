import { Link, useLocation } from "wouter";
import { Activity, Beaker } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Header() {
  const [location] = useLocation();

  return (
    <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center">
            <Activity className="w-5 h-5 text-primary-foreground" />
          </div>
          <Link href="/">
            <span className="font-semibold text-lg tracking-tight cursor-pointer hover:text-primary transition-colors">
              Fusion Fever
            </span>
          </Link>
          <span className="ml-2 text-xs font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">
            CLINICAL v1.0
          </span>
        </div>
        
        <nav className="flex items-center gap-4">
          <Link href="/calibration">
            <Button variant={location === '/calibration' ? 'secondary' : 'ghost'} size="sm" className="gap-2">
              <Beaker className="w-4 h-4" />
              Calibration
            </Button>
          </Link>
        </nav>
      </div>
    </header>
  );
}
