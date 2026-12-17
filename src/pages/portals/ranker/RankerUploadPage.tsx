import StandingsUploadPage from "./StandingsUploadPage";
import WallOfFameUploadPage from "./WallOfFameUploadPage";
import ManagerPhotoUploadSection from "./ManagerPhotoUploadSection";

export default function RankerUploadPage() {
  return (
    <div className="space-y-8 pb-8">
      <StandingsUploadPage />
      <ManagerPhotoUploadSection />
      <WallOfFameUploadPage />
    </div>
  );
}
