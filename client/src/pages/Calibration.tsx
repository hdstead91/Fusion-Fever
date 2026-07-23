import { Link } from "wouter";
import { ArrowLeft, CheckCircle2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Calibration() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-4 py-8">
        
        <div className="flex items-center gap-4 mb-8">
          <Link href="/">
            <Button variant="outline" size="sm" className="gap-2 border-slate-200">
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Anaglyph Calibration</h1>
        </div>

        <div className="bg-slate-50 border border-slate-200 p-6 rounded-sm mb-8 space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-800">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            Calibration Instructions
          </h2>
          <ul className="list-disc list-inside space-y-2 text-slate-600 ml-4">
            <li>Ensure device brightness is at maximum.</li>
            <li>Turn off any "Night Shift" or "True Tone" color filters.</li>
            <li>Close the left eye (Red lens). The RED block below should disappear into the white background.</li>
            <li>Close the right eye (Green lens). The GREEN block below should disappear.</li>
          </ul>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Red Calibration */}
          <div className="space-y-4 border border-slate-200 rounded-sm p-4">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-slate-800">Left Eye (Red Filter)</h3>
              <span className="text-xs font-mono bg-slate-100 px-2 py-1 rounded">#FF0000</span>
            </div>
            {/* Pure Red Block */}
            <div className="w-full aspect-video" style={{ backgroundColor: '#FF0000' }} />
            <div className="text-sm text-slate-500 flex gap-2 items-start">
              <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <p>Looking through the RED lens only, this block should look bright and blend with the white background.</p>
            </div>
          </div>

          {/* Green Calibration */}
          <div className="space-y-4 border border-slate-200 rounded-sm p-4">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-slate-800">Right Eye (Green Filter)</h3>
              <span className="text-xs font-mono bg-slate-100 px-2 py-1 rounded">#00FF00</span>
            </div>
            {/* Pure Green Block */}
            <div className="w-full aspect-video" style={{ backgroundColor: '#00FF00' }} />
            <div className="text-sm text-slate-500 flex gap-2 items-start">
              <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <p>Looking through the GREEN lens only, this block should look bright and blend with the white background.</p>
            </div>
          </div>

          {/* Yellow Calibration */}
          <div className="space-y-4 border border-slate-200 rounded-sm p-4 md:col-span-2">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-slate-800">Binocular Target</h3>
              <span className="text-xs font-mono bg-slate-100 px-2 py-1 rounded">#FFFF00</span>
            </div>
            {/* Pure Yellow Block */}
            <div className="w-full h-32" style={{ backgroundColor: '#FFFF00' }} />
            <div className="text-sm text-slate-500 flex gap-2 items-start">
              <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <p>Yellow targets are visible to both eyes (both red and green lenses allow yellow light components through).</p>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
