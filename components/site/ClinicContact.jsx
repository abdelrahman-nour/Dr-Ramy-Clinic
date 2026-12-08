import { clinic } from "@/config/clinic";
import Icon from "@/components/ui/Icon";
export default function ClinicContact() {
  return <a href={`tel:${clinic.phone}`} aria-label={`اتصل بالعيادة على ${clinic.phone}`} title="اتصل بالعيادة"
    className="fixed left-4 bottom-5 z-40 flex size-14 items-center justify-center rounded-full bg-primary text-white shadow-lg border-2 border-white transition-transform hover:scale-110 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-accent">
    <Icon name="phone" size={24} />
  </a>;
}

