import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import Home             from "@/pages/Home";
import Session          from "@/pages/Session";
import Calibration      from "@/pages/Calibration";
import DancePadCalibrate from "@/pages/DancePadCalibrate";

function Router() {
  return (
    <Switch>
      <Route path="/"             component={Home} />
      <Route path="/session"      component={Session} />
      <Route path="/calibration"  component={Calibration} />
      <Route path="/pad-calibrate" component={DancePadCalibrate} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
