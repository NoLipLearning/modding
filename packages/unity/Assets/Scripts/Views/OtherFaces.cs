using PaidLeave.GameSound;
using PaidLeave.People;
using PaidLeave.Sim;

namespace PaidLeave.Views
{
    using Seen = PaidLeave.People.Seen;
    using IPerson = PaidLeave.People.IPerson;
    /// The voice and the face of anybody who isn't a suspect or a bystander (the second half of `drawOther`; People/Poses/FramePosing.cs has the first).
    public sealed class OtherFaces
    {
        readonly Mouths mouths;
        public OtherFaces(Mouths mouths) => this.mouths = mouths;

        /// How far their mouth is open. `slot`: whose recording moves it; `open`: for a noise with no recording.
        public int Mouth(string slot, int open = 0)
        {
            var said = slot == null ? 0 : mouths.Read(slot);
            return said != 0 ? said : open;
        }

        /// Call it once they are posed. `eyes`: where they look, unless what they are doing has them look at something. `heard`: somebody
        /// talking near them, who comes before that. `face`: hurt or out cold, so no acting.
        public void Show(IPerson h, string who, TypesFrame f, double seed, double x, double z, double yaw, Seen eyes, string face = null, string slot = null, int open = 0, Seen heard = null)
        {
            // A face full of pepper spray hurts, whoever's it is.
            var blind = FramePosing.Blind(f, who);
            face ??= blind ? "pain" : null;
            var a = face != null ? null : f.acting?[who];
            var gaze = heard == null ? a?.gaze : null;
            h.Update(f.t);
            h.SetFace(new FaceInput
            {
                mood = face, opening = Mouth(slot, open),
                eyes = a == null ? 0 : Attention.EyeState(f.t, seed, new XZ { x = x, z = z }, yaw, f.officer.pos),
                expression = a?.expression, t = f.t, speaking = slot == null ? null : mouths.Speaking(slot), blind = blind,
                gaze = face != null ? null : heard ?? (gaze != null ? new Seen { x = gaze.x, z = gaze.z } : eyes),
            });
        }
    }
}
