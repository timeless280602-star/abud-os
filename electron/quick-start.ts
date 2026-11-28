// A single explicit, persisted profile choice. No credential contents are retained here.
import type { FishVoiceProfile } from "./free-voice";
type Profile = {quickStartReviewed:boolean;groqFreeChat:boolean;groqFreeStt:boolean;fishFreeVoice:boolean;fishVoiceProfile:FishVoiceProfile;autoRecallLocal:boolean;voiceId:string};
export function quickStartPlan(p:Profile,keys:{groq:boolean;fish:boolean}){
 const fishReady=keys.fish&&!!p.voiceId.trim();
 // Existing Quick Start users get only the engine migration, never another Groq opt-in.
 if(p.quickStartReviewed){
   const originalReview=fishReady&&p.fishFreeVoice&&p.fishVoiceProfile==="pending";
   return {review:originalReview,prompt:originalReview,groq:false,fish:originalReview};
 }
 const groq=keys.groq,fish=fishReady;
 const review=groq||fish;
 const prompt=review&&((groq&&(!p.groqFreeChat||!p.groqFreeStt||p.autoRecallLocal))||(fish&&(!p.fishFreeVoice||p.fishVoiceProfile==="pending")));
 return {review,prompt,groq,fish};
}
export function quickStartPreferences<T extends Profile>(p:T,plan:ReturnType<typeof quickStartPlan>,accepted:boolean):T{
 return {...p,quickStartReviewed:true,...(accepted&&plan.groq?{groqFreeChat:true,groqFreeStt:true,autoRecallLocal:false}:{}),...(plan.fish&&accepted?{fishFreeVoice:true,fishVoiceProfile:"original" as const}:plan.fish&&p.fishVoiceProfile==="pending"?{fishVoiceProfile:"free" as const}:{})};
}
