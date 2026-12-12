export interface ModelCatalogItem {
  id: string;
  index: string;
  name: string;
  nameEn: string;
  category: string;
  categoryEn: string;
  tagline: string;
  taglineEn: string;
  blurb: string;
  blurbEn: string;
  tags: string[];
  tagsEn: string[];
  accent: string;
}

export const CATEGORIES: { vi: string; en: string }[] = [
  { vi: 'Chuyển động 2D & Ném', en: '2D Motion & Projectiles' },
  { vi: 'Động học 1D & Tròn', en: '1D & Circular Kinematics' },
  { vi: 'Động lực học & Dao động', en: 'Dynamics & Oscillations' },
  { vi: 'Động lượng & Năng lượng', en: 'Momentum & Energy' },
  { vi: 'Chất rắn, Chất lưu & Nhiệt học', en: 'Matter, Fluids & Thermal' },
  { vi: 'Sóng cơ & Âm học', en: 'Mechanical Waves & Sound' },
  { vi: 'Điện học & Từ học', en: 'Electricity & Magnetism' },
  { vi: 'Quang học', en: 'Optics' },
  { vi: 'Vật lý Lượng tử & Hạt nhân', en: 'Quantum & Nuclear Physics' },
];

type RawModelSpec = [
  id: string,
  catIdx: number,
  name: string,
  nameEn: string,
  tagline: string,
  taglineEn: string,
  tag: string,
  tagEn: string,
  accent: string,
];

const RAW_SPECS: RawModelSpec[] = [
  // 0: 2D Motion & Projectiles (11)
  ['projectile', 0, 'Ném xiên trên mặt phẳng', 'Oblique Projectile Motion', 'Quỹ đạo parabol kèm tầm bay xa và đỉnh cao', 'Parabolic trajectory with range and peak altitude', 'Parabol 2D', '2D Parabola', '#1D4ED8'],
  ['horizontal_launch', 0, 'Ném ngang từ độ cao', 'Horizontal Launch', 'Rơi tự do kết hợp chuyển động đều theo phương x', 'Horizontal uniform motion paired with free fall', 'Ném ngang', 'Horizontal Drop', '#1D4ED8'],
  ['drag2', 0, 'Ném xiên có lực cản không khí', 'Projectile with Air Drag', 'So sánh quỹ đạo thực có cản bình phương với chân không', 'Trajectory under quadratic drag vs vacuum parabola', 'Lực cản RK4', 'Quadratic Drag', '#DC2626'],
  ['incline_projectile', 0, 'Ném xiên lên/xuống mặt phẳng nghiêng', 'Projectile on Inclined Plane', 'Tìm giao điểm quỹ đạo với đường dốc nghiêng', 'Trajectory intersection with an inclined slope', 'Mặt nghiêng', 'Inclined Target', '#0E7E66'],
  ['river_boat', 0, 'Thuyền qua sông (cộng vận tốc)', 'River Boat Relative Motion', 'Tổng hợp vận tốc thuyền và dòng chảy qua sông', 'Vector addition of boat and river current velocities', 'Cộng vận tốc', 'Vector Sum', '#0E7E66'],
  ['monkey_hunter', 0, 'Bắn mục tiêu rơi tự do', 'Monkey and Hunter', 'Ngắm thẳng vào vật thả rơi đồng thời cùng gia tốc g', 'Simultaneous drop and aimed projectile interception', 'Cùng rơi g', 'Common Free Fall', '#B45309'],
  ['crosswind', 0, 'Ném xiên trong gió ngang', 'Projectile in Crosswind', 'Gia tốc ngang làm lệch đối xứng đường bay', 'Horizontal wind acceleration deforming flight symmetry', 'Gió ngang', 'Crosswind', '#1D4ED8'],
  ['wall_bounce', 0, 'Ném nảy đàn hồi nhiều lần', 'Bouncing Projectile', 'Va chạm sàn với hệ số phục hồi e', 'Repeated floor impacts with restitution coefficient e', 'Phục hồi e', 'Restitution e', '#B45309'],
  ['moving_frame', 0, 'Ném vật từ xe đang chuyển động', 'Projectile from Moving Cart', 'Quan sát quỹ đạo trong hệ quy chiếu gắn xe và mặt đất', 'Motion viewed from cart frame vs ground inertial frame', 'Hệ quy chiếu', 'Reference Frame', '#0E7E66'],
  ['two_projectiles', 0, 'Hai vật ném gặp nhau trên không', 'Two Colliding Projectiles', 'Điều kiện gặp nhau của hai chuyển động parabol', 'Mid-air interception of two independent projectiles', 'Gặp nhau 2D', '2D Intercept', '#1D4ED8'],
  ['launch_compare', 0, 'So sánh góc ném phụ nhau', 'Complementary Launch Angles', 'Cùng tốc độ đầu ở góc α và 90° − α cho cùng tầm xa', 'Equal range for complementary launch angles', 'Tầm xa bằng nhau', 'Equal Range', '#0E7E66'],

  // 1: 1D & Circular Kinematics (21)
  ['uniform', 1, 'Chuyển động thẳng biến đổi đều', 'Uniformly Accelerated 1D Motion', 'Đồ thị toạ độ parabol và vận tốc tuyến tính', 'Quadratic position and linear velocity evolution', 'Động học 1D', '1D Kinematics', '#1D4ED8'],
  ['freefall', 1, 'Rơi tự do & ném thẳng đứng', 'Free Fall & Vertical Throw', 'Gia tốc trọng trường không đổi theo trục y hướng lên', 'Constant gravitational acceleration along vertical axis', 'Trọng trường', 'Free Fall', '#DC2626'],
  ['braking', 1, 'Quãng đường hãm phanh', 'Braking & Stopping Distance', 'Tính thời gian và quãng đường dừng hẳn khi phanh gấp', 'Stopping time and distance under deceleration', 'An toàn phanh', 'Deceleration', '#DC2626'],
  ['two_cars', 1, 'Hai xe chuyển động gặp nhau', 'Two-Vehicle Meeting', 'Tìm thời điểm và vị trí gặp nhau trên trục Ox', 'Intersection time and coordinate on linear road', 'Gặp nhau 1D', '1D Meeting', '#1D4ED8'],
  ['circular', 1, 'Chuyển động tròn đều', 'Uniform Circular Motion', 'Tốc độ dài không đổi, gia tốc hướng tâm luôn vuông góc v', 'Constant speed with radial centripetal acceleration', 'Tròn đều', 'Circular UCM', '#0E7E66'],
  ['staged', 1, 'Chuyển động nhiều giai đoạn', 'Multi-Stage Linear Motion', 'Ghép nối tăng tốc, chạy đều và hãm phanh liên tiếp', 'Piecewise acceleration, cruise, and braking phases', 'Đa giai đoạn', 'Piecewise', '#1D4ED8'],
  ['avg_speed', 1, 'Tốc độ trung bình trên đoạn đường', 'Average Speed Analysis', 'Phân biệt tốc độ trung bình và vận tốc trung bình', 'Comparing average speed vs average velocity', 'Vận tốc TB', 'Average Speed', '#B45309'],
  ['bounce', 1, 'Bóng nảy thẳng đứng mất năng lượng', 'Vertical Bouncing Ball', 'Chuỗi nảy giảm dần độ cao theo hệ số e²', 'Diminishing rebound heights scaling by e²', 'Nảy 1D', '1D Rebound', '#B45309'],
  ['drag_fall', 1, 'Rơi có lực cản đạt vận tốc giới hạn', 'Terminal Velocity Fall', 'Gia tốc giảm dần tới 0 khi lực cản cân bằng trọng lực', 'Asymptotic approach to terminal fall speed', 'Vận tốc giới hạn', 'Terminal Speed', '#DC2626'],
  ['circular_variable', 1, 'Chuyển động tròn biến đổi đều', 'Non-Uniform Circular Motion', 'Tổng hợp gia tốc tiếp tuyến và gia tốc hướng tâm', 'Combined tangential and centripetal acceleration', 'Gia tốc toàn phần', 'Total Accel', '#0E7E66'],
  ['uniform_velocity', 1, 'Chuyển động thẳng đều', 'Uniform Linear Motion', 'Vận tốc hằng số và đồ thị đường thẳng x(t)', 'Constant velocity with linear x(t) graph', 'Thẳng đều', 'Constant v', '#1D4ED8'],
  ['pursuit', 1, 'Bài toán đuổi kịp nhau', 'Linear Pursuit Problem', 'Xe sau tăng tốc đuổi kịp xe trước chạy đều', 'Accelerating pursuer catching steady target', 'Đuổi kịp', 'Pursuit', '#1D4ED8'],
  ['second_interval', 1, 'Quãng đường đi trong giây thứ n', 'Distance in the n-th Second', 'Kiểm chứng Δsₙ = v₀ + a(n − 0.5)', 'Stepwise displacement per 1-second interval', 'Giây thứ n', 'Interval Δs', '#B45309'],
  ['jerk', 1, 'Chuyển động có độ giật (da/dt)', 'Variable-Acceleration Jerk Motion', 'Gia tốc thay đổi tuyến tính theo thời gian', 'Linearly varying acceleration profile', 'Độ giật j', 'Jerk da/dt', '#DC2626'],
  ['conveyor', 1, 'Vật trượt trên băng chuyền', 'Object on Moving Conveyor', 'Ma sát trượt đồng bộ vận tốc vật bằng vận tốc băng tải', 'Kinetic friction accelerating block to belt speed', 'Băng chuyền', 'Conveyor', '#0E7E66'],
  ['vertical_meet', 1, 'Hai vật rơi và ném lên gặp nhau', 'Vertical Drop & Throw Intercept', 'Một vật thả từ trên cao, một vật ném lên từ đất', 'Simultaneous drop from height and upward launch', 'Gặp nhau đứng', 'Vertical Meet', '#1D4ED8'],
  ['p42_angular_linear', 1, 'Liên hệ tốc độ góc & tốc độ dài', 'Angular vs Linear Speed', 'Hai điểm khác bán kính trên cùng đĩa quay rắn', 'Rigid rotating disc comparing inner and outer points', 'v = ω·r', 'v = ω·r', '#0E7E66'],
  ['p43_centripetal_accel', 1, 'Gia tốc hướng tâm a_ht = v²/R', 'Centripetal Acceleration', 'Độ lớn và hướng vectơ gia tốc luôn hướng vào tâm', 'Radial inward acceleration magnitude and vector', 'Hướng tâm', 'Centripetal', '#DC2626'],
  ['p45_period_frequency', 1, 'Chu kỳ T, tần số f và ω', 'Period, Frequency & Angular Speed', 'Liên hệ T = 1/f và ω = 2πf trên vòng tròn', 'Harmonic and circular period-frequency coupling', 'T & f', 'T & f', '#0E7E66'],
  ['p46_circular_linear', 1, 'Trải cung tròn sang đường thẳng', 'Unrolling Arc Length s = Rθ', 'Hình dung góc radian bằng cung tròn trải phẳng', 'Visualizing radians via unrolled circular arc', 'Radian s=Rθ', 'Radian Arc', '#1D4ED8'],
  ['p48_rotating_drum', 1, 'Lực bám trong lồng quay ly tâm', 'Centrifugal Rotating Drum', 'Điều kiện tốc độ góc tối thiểu để vật không trượt xuống', 'Minimum angular velocity preventing wall slip', 'Lồng quay', 'Spinning Drum', '#B45309'],

  // 2: Dynamics & Oscillations (26)
  ['incline', 2, 'Vật trượt trên mặt phẳng nghiêng', 'Block on Inclined Plane', 'Phân tích trọng lực, phản lực N và ma sát trượt', 'Force decomposition along slope with friction', 'Định luật II Newton', 'Newton II Slope', '#B45309'],
  ['spring', 2, 'Con lắc lò xo (có/không tắt dần)', 'Mass-Spring Oscillator', 'Tích phân RK4 dao động điều hoà và tắt dần nhớt', 'RK4 harmonic & damped mass-spring dynamics', 'Lò xo RK4', 'Spring RK4', '#0E7E66'],
  ['pendulum', 2, 'Con lắc đơn góc lớn phi tuyến', 'Nonlinear Simple Pendulum', 'So sánh chu kỳ thực tích phân với công thức góc nhỏ', 'Exact nonlinear ODE vs small-angle approximation', 'Con lắc đơn', 'Pendulum ODE', '#0E7E66'],
  ['orbit', 2, 'Chuyển động quỹ đạo hấp dẫn', 'Keplerian Orbital Motion', 'Quỹ đạo tròn, elip và vận tốc vũ trụ cấp 1, cấp 2', 'Two-body central gravity orbits and escape speed', 'Kepler 2 vật', 'Central Orbit', '#1D4ED8'],
  ['double_pendulum', 2, 'Con lắc kép hỗn độn', 'Chaotic Double Pendulum', 'Hệ phương trình Euler–Lagrange nhạy cảm điều kiện đầu', 'Coupled chaotic Euler-Lagrange pendulum system', 'Hỗn độn', 'Chaotic System', '#DC2626'],
  ['shm', 2, 'Dao động điều hoà x = A cos(ωt + φ)', 'Simple Harmonic Motion (SHM)', 'Vòng tròn lượng giác, pha ban đầu và đồ thị v, a', 'Phase-circle representation with velocity & accel', 'Điều hoà', 'Harmonic SHM', '#0E7E66'],
  ['lissajous', 2, 'Tổng hợp dao động vuông góc Lissajous', 'Lissajous Curve Synthesis', 'Giao thoa quỹ đạo 2D theo tỉ số tần số và độ lệch pha', '2D orthogonal oscillation frequency ratios', 'Lissajous', 'Lissajous', '#1D4ED8'],
  ['friction_block', 2, 'Ma sát nghỉ và ma sát trượt', 'Static & Kinetic Friction', 'Ngưỡng lực kéo vượt ma sát nghỉ cực đại μₛN', 'Transition across maximum static friction threshold', 'Ma sát', 'Friction', '#B45309'],
  ['atwood', 2, 'Hệ ròng rọc Atwood', 'Atwood Machine', 'Tính gia tốc chung và lực căng dây nối hai vật', 'Coupled two-mass tension and acceleration', 'Ròng rọc', 'Atwood Pulley', '#B45309'],
  ['hemisphere', 2, 'Trượt rời mặt bán cầu nhẵn', 'Sliding Off Smooth Hemisphere', 'Xác định góc tách rời khi phản lực N giảm về 0', 'Detachment angle where normal reaction vanishes', 'Điểm tách rời', 'Detachment', '#DC2626'],
  ['buoyancy', 2, 'Lực đẩy Archimedes & nổi chìm', 'Buoyancy & Archimedes Principle', 'Dao động điều hoà khi khối vật nhấp nhô mặt nước', 'Vertical damped oscillation under buoyant force', 'Archimedes', 'Buoyancy', '#0E7E66'],
  ['elevator', 2, 'Trọng lượng biểu kiến trong thang máy', 'Apparent Weight in Elevator', 'Phản lực sàn N = m(g + a) khi thang máy tăng/giảm tốc', 'Effective gravity and normal scale reading', 'Lực quán tính', 'Apparent Weight', '#B45309'],
  ['two_ropes', 2, 'Cân bằng tĩnh vật treo hai dây', 'Static Two-Rope Equilibrium', 'Giải lực căng T₁, T₂ theo hai góc treo bất kỳ', 'Tension triangle equilibrium under gravity', 'Cân bằng lực', 'Equilibrium', '#0E7E66'],
  ['pulley_table', 2, 'Vật trên bàn kéo qua ròng rọc mép bàn', 'Table-Edge Pulley System', 'Liên kết ma sát mặt bàn và trọng vật treo thẳng đứng', 'Horizontal friction coupled to hanging weight', 'Hệ nối dây', 'Coupled Table', '#B45309'],
  ['train_three', 2, 'Ba toa tàu nối tiếp chịu lực kéo', 'Three-Car Train Dynamics', 'Tính gia tốc và lực căng tại hai móc nối T₁₂, T₂₃', 'Multi-body internal tension distribution', 'Hệ nhiều vật', '3-Body Tension', '#1D4ED8'],
  ['stacked', 2, 'Hai vật chồng lên nhau trượt tương đối', 'Stacked Blocks with Friction', 'Xác định ngưỡng lực gây trượt giữa khối trên và dưới', 'Coupled friction and relative slip threshold', 'Vật chồng', 'Stacked Blocks', '#DC2626'],
  ['wedge', 2, 'Vật trượt trên nêm tự do', 'Block on Movable Wedge', 'Bảo toàn động lượng ngang giữa khối nhỏ và nêm lớn', 'Coupled motion of block and frictionless wedge', 'Nêm trượt', 'Movable Wedge', '#0E7E66'],
  ['banked_curve', 2, 'Đường vòng nghiêng có tốc độ thiết kế', 'Banked Curve Mechanics', 'Phản lực mặt đường nghiêng tạo lực hướng tâm', 'Cornering speed with lateral incline support', 'Đường vòng', 'Banked Curve', '#1D4ED8'],
  ['hill_curve', 2, 'Chuyển động qua đỉnh cầu vồng lồi', 'Motion Over Convex Bridge', 'Giảm phản lực trên đỉnh dốc và giới hạn v_max = √(gR)', 'Normal force reduction over curved crest', 'Cầu vồng', 'Convex Crest', '#B45309'],
  ['vertical_loop', 2, 'Vòng nhào lộn thẳng đứng', 'Vertical Loop-the-Loop', 'Điều kiện bảo toàn năng lượng qua đỉnh v₀ ≥ √(5gR)', 'Minimum entry speed to complete vertical loop', 'Vòng thẳng đứng', 'Vertical Loop', '#DC2626'],
  ['turntable', 2, 'Vật đặt trên đĩa quay tròn', 'Coin on Rotating Turntable', 'So sánh lực ma sát nghỉ cực đại với lực hướng tâm mω²r', 'Friction limit against centripetal demand', 'Đĩa quay', 'Turntable', '#0E7E66'],
  ['springs_series', 2, 'Lò xo ghép nối tiếp & song song', 'Series & Parallel Springs', 'Độ cứng tương đương k_tđ của hệ hai lò xo', 'Equivalent stiffness for combined springs', 'Ghép lò xo', 'Spring Network', '#0E7E66'],
  ['power_lift', 2, 'Động cơ kéo tời nâng vật', 'Motor Hoist Power & Lift', 'Cân bằng công suất tời P = F·v và gia tốc nâng', 'Power-limited cable hoist acceleration', 'Công suất nâng', 'Hoist Power', '#B45309'],
  ['lever', 2, 'Cân bằng đòn bẩy & mô-men lực', 'Lever & Torque Balance', 'Quy tắc mô-men M = F·d quanh điểm tựa cố định', 'Static rotational torque equilibrium', 'Mô-men lực', 'Torque Lever', '#0E7E66'],
  ['accel_pendulum', 2, 'Con lắc trong toa xe tăng tốc', 'Pendulum in Accelerating Cart', 'Góc nghiêng cân bằng mới theo trọng lực hiệu dụng g\'', 'Tilted equilibrium angle under pseudo-gravity', 'Hệ phi quán tính', 'Non-Inertial', '#B45309'],
  ['p77_forced', 2, 'Dao động cưỡng bức & Cộng hưởng', 'Forced Oscillation & Resonance', 'Biên độ cực đại khi tần số ngoại lực Ω ≈ ω₀', 'Amplitude resonance curve and phase lag', 'Cộng hưởng', 'Resonance', '#DC2626'],

  // 3: Momentum & Energy (19)
  ['collision', 3, 'Va chạm 1D đàn hồi & không đàn hồi', '1D Collision & Restitution', 'Bảo toàn động lượng trong mọi giá trị hệ số phục hồi e', 'Momentum conservation across elastic/inelastic impacts', 'Va chạm 1D', '1D Collision', '#1D4ED8'],
  ['work_energy', 3, 'Định lý động năng có ma sát', 'Work-Energy Theorem', 'Công lực kéo xiên trừ công ma sát bằng ΔW_đ', 'Net pull minus friction work equals ΔK', 'Định lý động năng', 'Work-Energy', '#B45309'],
  ['impulse', 3, 'Xung lượng của lực & biến thiên động lượng', 'Impulse-Momentum Theorem', 'Tích phân diện tích F(t) dt bằng độ biến thiên p', 'Force-time impulse integral equals Δp', 'Xung lượng', 'Impulse ∫Fdt', '#B45309'],
  ['oblique_collision', 3, 'Va chạm xiên hai chiều 2D', '2D Oblique Collision', 'Bảo toàn vectơ động lượng pₓ, pᵧ; góc 90° khi m₁=m₂, e=1', '2D momentum vector conservation & scattering', 'Va chạm 2D', '2D Impact', '#1D4ED8'],
  ['incline_bounce', 3, 'Thả bóng nảy trên mặt phẳng nghiêng', 'Bouncing Down Inclined Slope', 'Chuỗi bước nhảy parabol tăng dần dọc dốc nghiêng', 'Successive elastic bounces descending ramp', 'Nảy trên dốc', 'Slope Bounce', '#0E7E66'],
  ['m01_momentum', 3, 'Động lượng hệ vật & động năng tổng', 'System Momentum vs Kinetic Energy', 'Hai vật bay ngược chiều có p_tổng = 0 nhưng K > 0', 'Zero vector momentum with positive scalar energy', 'Động lượng p', 'Momentum p', '#1D4ED8'],
  ['m04_conservation', 3, 'Đạn nổ trên không (bảo toàn động lượng)', 'Mid-Air Shell Explosion', 'Tổng động lượng tức thời trước và sau khi nổ không đổi', 'Momentum conservation across fragmentation', 'Đạn nổ', 'Explosion', '#DC2626'],
  ['m08_center_of_mass', 3, 'Khối tâm & định lý König', 'Center of Mass & König Theorem', 'Tách động năng hệ thành chuyển động khối tâm và nội tại', 'Splitting K into CM and internal frame terms', 'Khối tâm CM', 'Center of Mass', '#0E7E66'],
  ['m09_multi_body', 3, 'Chuỗi va chạm truyền vận tốc nhiều bi', 'Multi-Body Collision Cascade', 'Khuếch đại vận tốc khi khối lượng bi sau giảm dần', 'Velocity amplification along mass cascade', 'Chuỗi va chạm', 'Mass Cascade', '#1D4ED8'],
  ['m10_recoil', 3, 'Giật lùi do bung lò xo giữa hai xe', 'Spring-Loaded Recoil Carts', 'Phân chia động năng tỉ lệ nghịch khối lượng khi bung lò xo', 'Internal potential energy split in recoil', 'Giật lùi', 'Recoil', '#B45309'],
  ['e01_work', 3, 'Công cơ học A = F·s·cosα', 'Mechanical Work A = Fs cosα', 'Công dương, công bằng 0 và công cản theo góc hợp lực', 'Positive, zero, and negative work regimes', 'Công cơ học', 'Work Fs cosα', '#B45309'],
  ['e04_power', 3, 'Công suất tức thời & trung bình', 'Instantaneous & Average Power', 'So sánh P_tb và P(t) = F·v(t) khi tăng tốc đều', 'Instantaneous F·v(t) vs average power output', 'Công suất P', 'Power F·v', '#B45309'],
  ['e05_kinetic', 3, 'Động năng & định luật bình phương tốc độ', 'Kinetic Energy Scaling ½mv²', 'Tốc độ tăng gấp đôi làm động năng và quãng phanh tăng 4 lần', 'Quadratic speed dependence of energy & braking', 'Động năng', 'Kinetic ½mv²', '#1D4ED8'],
  ['e06_potential', 3, 'Thế năng trọng trường & chọn gốc', 'Gravitational Potential Reference', 'Giá trị W_t phụ thuộc mốc chọn nhưng ΔW_t bất biến', 'Reference height independence of ΔU', 'Thế năng', 'Potential mgh', '#0E7E66'],
  ['e07_mechanical', 3, 'Cơ năng trong trường hợp có ma sát', 'Mechanical Energy with Friction', 'Độ giảm cơ năng đúng bằng độ lớn công lực ma sát', 'Mechanical energy dissipation equals friction loss', 'Hao hụt cơ năng', 'Energy Loss', '#DC2626'],
  ['e08_conservation', 3, 'Bảo toàn cơ năng vật ném đứng', 'Vertical Mechanical Conservation', 'Chuyển hoá liên tục giữa động năng và thế năng', 'Continuous K ↔ U exchange under gravity', 'Bảo toàn E', 'Conserved E', '#0E7E66'],
  ['e09_transformation', 3, 'Dốc nhẵn nối đoạn ngang có ma sát', 'Ramp to Rough Flat Transition', 'Tính quãng đường dừng lại sau khi trượt hết máng cong', 'Gravitational potential converted to friction heat', 'Chuyển hoá E', 'Ramp to Flat', '#B45309'],
  ['e10_efficiency', 3, 'Hiệu suất mặt phẳng nghiêng', 'Inclined Plane Efficiency', 'Tỉ số công có ích mgh trên tổng công kéo toàn phần', 'Useful lift work ratio over total pull work', 'Hiệu suất H', 'Efficiency η', '#0E7E66'],
  ['e11_multi_force', 3, 'Tổng công nhiều lực đồng quy', 'Multi-Force Work Superposition', 'Cộng đại số công từng lực bằng công của hợp lực', 'Algebraic sum of individual force works', 'Hợp lực & công', 'Superposition', '#1D4ED8'],

  // 4: Matter, Fluids & Thermal (15)
  ['p51_tensile_strain', 4, 'Biến dạng kéo nén & mô-đun Young', 'Tensile Stress & Young Modulus', 'Quan hệ ứng suất σ = E·ε trong giới hạn đàn hồi', 'Linear elastic stress-strain Hookean regime', 'Đàn hồi rắn', 'Young Modulus', '#B45309'],
  ['p52_hooke_law', 4, 'Định luật Hooke & thế năng đàn hồi', 'Hooke Law & Elastic Energy', 'Lực đàn hồi F = −k·Δℓ và diện tích công 1/2 k Δℓ²', 'Restoring spring force and elastic work area', 'Định luật Hooke', 'Hooke Law', '#0E7E66'],
  ['p53_density_volume', 4, 'Khối lượng riêng & đo thể tích', 'Density & Mass-Volume Relation', 'So sánh khối lượng riêng các chất ρ = m / V', 'Material density comparison m = ρV', 'Khối lượng riêng', 'Density ρ', '#1D4ED8'],
  ['p54_solid_pressure', 4, 'Áp suất chất rắn p = F / S', 'Solid Surface Pressure', 'Cùng trọng lượng đặt trên tiết diện nhỏ tạo áp suất lớn', 'Contact area dependence of solid pressure', 'Áp suất p=F/S', 'Pressure F/S', '#B45309'],
  ['p55_hydrostatic_pressure', 4, 'Áp suất thuỷ tĩnh p = p₀ + ρgh', 'Hydrostatic Fluid Pressure', 'Áp suất chất lỏng tăng tuyến tính theo độ sâu h', 'Linear depth pressure gradient in fluid', 'Thuỷ tĩnh ρgh', 'Hydrostatic', '#1D4ED8'],
  ['p61_thermal_equilibrium', 4, 'Cân bằng nhiệt & định luật làm nguội Newton', 'Thermal Equilibrium & Cooling', 'Nhiệt độ vật tiến tiệm cận hàm mũ về nhiệt độ môi trường', 'Exponential cooling toward ambient temperature', 'Cân bằng nhiệt', 'Newton Cooling', '#DC2626'],
  ['p62_thermal_expansion', 4, 'Sự nở dài vì nhiệt ΔL = α·L₀·ΔT', 'Linear Thermal Expansion', 'Độ giãn nở thanh kim loại khi tăng nhiệt độ', 'Thermal elongation of metal bars and rails', 'Nở dài ΔL', 'Expansion', '#B45309'],
  ['p63_specific_heat', 4, 'Nhiệt dung riêng Q = m·c·ΔT', 'Specific Heat Heating Curve', 'Tốc độ tăng nhiệt phụ thuộc khối lượng và nhiệt dung riêng', 'Constant-power heating temperature slope', 'Nhiệt dung c', 'Specific Heat', '#DC2626'],
  ['p64_calorimetry', 4, 'Phương trình cân bằng nhiệt lượng kế', 'Calorimetry Heat Exchange', 'Nhiệt lượng toả ra bằng nhiệt lượng thu vào Q_toả = Q_thu', 'Heat exchange equilibrium temperature', 'Nhiệt lượng kế', 'Calorimetry', '#B45309'],
  ['p65_latent_fusion', 4, 'Nóng chảy & nhiệt nóng chảy riêng λ', 'Latent Heat of Fusion', 'Nhiệt độ giữ nguyên ở 0°C trong suốt quá trình tan đá', 'Isothermal solid-liquid phase plateau', 'Nóng chảy λ', 'Latent Fusion', '#1D4ED8'],
  ['p66_latent_vaporization', 4, 'Hoá hơi & nhiệt hoá hơi riêng L', 'Latent Heat of Vaporization', 'Chuyển pha lỏng-hơi tại điểm sôi dưới áp suất chuẩn', 'Boiling phase plateau and vaporization heat', 'Hoá hơi L', 'Vaporization', '#DC2626'],
  ['p67_ideal_gas', 4, 'Phương trình trạng thái khí lý tưởng', 'Ideal Gas Law PV = nRT', 'Liên hệ giữa áp suất, thể tích và nhiệt độ tuyệt đối K', 'Clapeyron equation in pressure-volume space', 'Clapeyron', 'Ideal Gas PV=nRT', '#0E7E66'],
  ['p68_gas_processes', 4, 'Ba đẳng quá trình khí lý tưởng', 'Isothermal, Isobaric & Isochoric', 'Đường đẳng nhiệt (Boyle), đẳng áp (Charles) và đẳng tích', 'Classic thermodynamic curves on P-V plane', 'Đẳng quá trình', 'Gas Processes', '#0E7E66'],
  ['p69_gas_work', 4, 'Công dãn nở khí lý tưởng A = ∫P dV', 'Thermodynamic Gas Work', 'Tính công đẳng nhiệt bằng tích phân đường P(V)', 'Path integral work under P(V) expansion curve', 'Công khí ∫PdV', 'Gas Work', '#B45309'],
  ['p610_first_law', 4, 'Nguyên lý I Nhiệt động lực học ΔU = Q + A', 'First Law of Thermodynamics', 'Cân bằng nhiệt lượng trao đổi, công và nội năng khí', 'Internal energy conservation ΔU = Q - W', 'Nguyên lý I NĐLH', '1st Law ΔU=Q-W', '#DC2626'],

  // 5: Mechanical Waves & Sound (5)
  ['p78_wave', 5, 'Sóng cơ lan truyền y(x,t)', 'Traveling Mechanical Wave', 'Biên độ, bước sóng λ, chu kỳ T và vận tốc truyền sóng v = λf', 'Sinusoidal wave propagation y = A sin(kx - ωt)', 'Sóng truyền', 'Traveling Wave', '#1D4ED8'],
  ['p79_wave_types', 5, 'Phân biệt sóng ngang và sóng dọc', 'Transverse vs Longitudinal Waves', 'So sánh phương dao động phần tử với phương truyền sóng', 'Particle oscillation orthogonal vs parallel to ray', 'Ngang & Dọc', 'Wave Types', '#0E7E66'],
  ['p710_interference', 5, 'Giao thoa hai nguồn sóng kết hợp', 'Two-Source Wave Interference', 'Cực đại khi hiệu đường đi d₂ − d₁ = kλ, cực tiểu bán nguyên', 'Constructive & destructive path-difference fringes', 'Giao thoa sóng', 'Interference', '#1D4ED8'],
  ['p711_standing', 5, 'Sóng dừng trên dây hai đầu cố định', 'Standing Waves on String', 'Nút sóng và bụng sóng ở điều kiện cộng hưởng L = kλ/2', 'Harmonic nodes and antinodes on clamped string', 'Sóng dừng', 'Standing Wave', '#0E7E66'],
  ['p712_sound', 5, 'Cường độ âm & mức cường độ âm dB', 'Sound Intensity & Decibels', 'Suy giảm theo định luật 1/r² và thang logarit L = 10 log(I/I₀)', 'Inverse-square spherical sound attenuation', 'Âm học dB', 'Acoustics dB', '#B45309'],

  // 6: Electricity & Magnetism (12)
  ['p81_coulomb', 6, 'Định luật Coulomb & tương tác điện tích', 'Coulomb Electrostatic Force', 'Lực hút đẩy tỉ lệ nghịch bình phương khoảng cách', 'Inverse-square electrostatic attraction and repulsion', 'Coulomb', 'Coulomb Law', '#1D4ED8'],
  ['p82_field', 6, 'Cường độ điện trường & nguyên lý chồng chất', 'Electric Field Superposition', 'Tổng hợp vectơ điện trường tại điểm M từ hai điện tích', 'Vector field superposition from dipole charges', 'Điện trường E', 'Electric Field', '#1D4ED8'],
  ['p83_potential', 6, 'Điện thế V(x) & liên hệ E = −dV/dx', 'Electric Potential & Gradient', 'Đường cong điện thế dọc trục và đạo hàm trường điện', 'Spatial electric potential and negative gradient', 'Điện thế V', 'Potential V', '#0E7E66'],
  ['p84_capacitor', 6, 'Tụ điện phẳng & năng lượng điện trường', 'Parallel-Plate Capacitor', 'Điện dung C phụ thuộc diện tích S, khoảng cách d và ε', 'Dielectric capacitance and stored field energy ½CU²', 'Tụ điện', 'Capacitor ½CU²', '#B45309'],
  ['p85_current', 6, 'Dòng điện & vận tốc trôi electron', 'Electric Current & Drift Speed', 'Liên hệ I = n·|e|·S·v_d và điện lượng chuyển qua tiết diện', 'Microscopic electron drift velocity in conductor', 'Vận tốc trôi', 'Drift Speed', '#1D4ED8'],
  ['p86_ohm', 6, 'Định luật Ohm toàn mạch E, r, R', 'Closed-Circuit Ohm Law', 'Đo dòng điện, hiệu điện thế ngoài và công suất tải cực đại', 'EMF, internal drop Ir, and load power matching', 'Ohm toàn mạch', 'Ohm Circuit', '#0E7E66'],
  ['p87_circuits', 6, 'Mạch điện trở nối tiếp & song song', 'Series & Parallel Resistors', 'Tính điện trở tương đương R_tđ, chia áp và chia dòng', 'Equivalent resistance, voltage & current dividers', 'Mạch R nối/song', 'Resistor Network', '#B45309'],
  ['p88_power', 6, 'Điện năng tiêu thụ & công suất điện', 'Electric Power & kWh Energy', 'Tính công dòng điện A = P·t và điện trở định mức thiết bị', 'RMS appliance power consumption and kWh billing', 'Công suất điện', 'Electric Power', '#DC2626'],
  ['p89_magnetic', 6, 'Lực Lorentz hạt mang điện trong từ trường', 'Lorentz Force Cyclotron Orbit', 'Bán kính quỹ đạo tròn R = mv/(|q|B) và chu kỳ quay', 'Circular cyclotron trajectory under B-field', 'Lực Lorentz', 'Cyclotron Orbit', '#1D4ED8'],
  ['p810_faraday', 6, 'Cảm ứng điện từ Faraday & máy phát', 'Faraday Induction & Generator', 'Từ thông Φ(t) và suất điện động cảm ứng biến thiên sin', 'Rotating coil magnetic flux and induced EMF', 'Faraday e = -dΦ/dt', 'Faraday EMF', '#0E7E66'],
  ['p811_lenz', 6, 'Định luật Lenz & phanh điện từ', 'Lenz Law & Magnetic Braking', 'Thanh trượt giảm tốc hàm mũ biến cơ năng thành nhiệt Joule', 'Eddy-like rail braking converting K to Joule heat', 'Định luật Lenz', 'Lenz Braking', '#DC2626'],
  ['p812_ac', 6, 'Mạch xoay chiều R–L–C nối tiếp', 'Series RLC AC Circuit', 'Tổng trở Z, góc lệch pha φ và điều kiện cộng hưởng điện', 'AC impedance phasor and resonant frequency f₀', 'RLC xoay chiều', 'AC RLC Circuit', '#1D4ED8'],

  // 7: Optics (12)
  ['p91_rays', 7, 'Truyền thẳng ánh sáng & vùng tối', 'Rectilinear Rays & Shadows', 'Xác định bán kính vùng bóng tối và bóng nửa tối sau vật cản', 'Geometric umbra and penumbra shadow radii', 'Bóng tối', 'Shadows', '#B45309'],
  ['p92_reflection', 7, 'Định luật phản xạ ánh sáng', 'Law of Specular Reflection', 'Góc phản xạ bằng góc tới và góc lệch tia sáng δ', 'Equal incidence/reflection angles on flat mirror', 'Phản xạ gương', 'Reflection', '#0E7E66'],
  ['p93_plane_mirror', 7, 'Tạo ảnh qua gương phẳng', 'Plane Mirror Virtual Image', 'Ảnh ảo đối xứng vật qua mặt phẳng gương với k = +1', 'Symmetric upright virtual image formation', 'Gương phẳng', 'Plane Mirror', '#1D4ED8'],
  ['p94_spherical_mirror', 7, 'Gương cầu lõm & gương cầu lồi', 'Spherical Mirrors', 'Dựng đường đi tia sáng qua tiêu điểm F = ±R/2', 'Paraxial focal ray tracing for curved mirrors', 'Gương cầu', 'Spherical Mirror', '#0E7E66'],
  ['p95_snell', 7, 'Khúc xạ ánh sáng (Định luật Snell)', 'Snell Refraction Law', 'Tia sáng bẻ góc qua mặt phân cách n₁ sinθ₁ = n₂ sinθ₂', 'Ray bending across refractive boundary interface', 'Khúc xạ Snell', 'Snell Law', '#1D4ED8'],
  ['p96_tir', 7, 'Phản xạ toàn phần & góc giới hạn', 'Total Internal Reflection (TIR)', 'Tia phản xạ hoàn toàn khi góc tới vượt ngưỡng sinθ_c = n₂/n₁', 'Critical angle threshold for optical waveguiding', 'Phản xạ toàn phần', 'Total Reflection', '#DC2626'],
  ['p97_convex_lens', 7, 'Thấu kính hội tụ mỏng', 'Converging Thin Lens', 'Dựng ảnh thật/ảo qua công thức thấu kính 1/f = 1/d + 1/d\'', 'Real/virtual image formation & paraxial ray trace', 'Thấu kính hội tụ', 'Convex Lens', '#0E7E66'],
  ['p98_concave_lens', 7, 'Thấu kính phân kỳ mỏng', 'Diverging Thin Lens', 'Luôn tạo ảnh ảo cùng chiều nhỏ hơn vật với f < 0', 'Virtual upright diminished image for negative f', 'Thấu kính phân kỳ', 'Concave Lens', '#1D4ED8'],
  ['p99_lens_system', 7, 'Hệ hai thấu kính đồng trục', 'Two-Lens Coaxial System', 'Ảnh của thấu kính thứ nhất đóng vai trò vật cho thấu kính sau', 'Cascaded coaxial lenses cross-checked via ABCD matrix', 'Hệ thấu kính', 'Lens System', '#B45309'],
  ['p910_interference', 7, 'Giao thoa ánh sáng hai khe Young', 'Young Double-Slit Interference', 'Khoảng vân i = λD/a và phân bố cường độ cos²', 'Optical fringe spacing and intensity pattern', 'Khe Young', 'Double-Slit', '#0E7E66'],
  ['p911_diffraction', 7, 'Nhiễu xạ ánh sáng qua một khe', 'Single-Slit Fraunhofer Diffraction', 'Vân sáng trung tâm rộng gấp đôi và các cực tiểu a sinθ = mλ', 'Fraunhofer sinc² intensity diffraction profile', 'Nhiễu xạ khe đơn', 'Diffraction', '#1D4ED8'],
  ['p912_dispersion', 7, 'Tán sắc ánh sáng qua lăng kính', 'Prism Dispersion (Cauchy Law)', 'Chiết suất thuỷ tinh phụ thuộc bước sóng tách chùm sáng trắng', 'Wavelength-dependent prism deviation spectrum', 'Tán sắc', 'Dispersion', '#DC2626'],

  // 4 & 2 & 8: Fluids (Bernoulli/Stokes), Rigid-Body Dynamics & Quantum/Nuclear (+9 -> 130)
  ['f01_bernoulli_venturi', 4, 'Ống Venturi & Phương trình Bernoulli', 'Bernoulli & Venturi Pipe Flow', 'Dòng chảy qua cổ thắt làm tăng tốc độ và giảm áp suất tĩnh', 'Continuity acceleration and Bernoulli pressure drop in constriction', 'Bernoulli', 'Bernoulli Flow', '#1D4ED8'],
  ['f02_stokes_viscous', 4, 'Rơi trong chất lỏng nhớt (Định luật Stokes)', 'Stokes Viscous Terminal Fall', 'Cân bằng trọng lực, lực đẩy Archimedes và lực cản nhớt 6πηrv', 'Laminar sphere fall balancing gravity, buoyancy, and viscous drag', 'Lực cản Stokes', 'Stokes Drag', '#0E7E66'],
  ['r01_rolling_incline', 2, 'Vật rắn lăn không trượt trên dốc nghiêng', 'Rigid-Body Rolling Down Incline', 'So sánh cầu đặc, đĩa trụ đặc và vành rỗng qua mô-men quán tính I', 'Comparing solid sphere, cylinder, and hoop via moment of inertia', 'Lăn vật rắn', 'Rigid Rolling', '#B45309'],
  ['r02_angular_momentum', 2, 'Bảo toàn mô-men động lượng (Thu tay quay)', 'Angular Momentum Conservation', 'Giảm bán kính quay làm tăng tốc độ góc ω và động năng quay', 'Inward mass retraction increases angular speed under constant L', 'Mô-men động lượng', 'Angular Momentum', '#0E7E66'],
  ['r03_physical_pendulum', 2, 'Con lắc vật lý & Định lý Huygens–Steiner', 'Compound Physical Pendulum', 'Thanh cứng dao động quanh trục lệch tâm với chiều dài rút gọn I/(md)', 'Rigid rod oscillation about offset pivot with Steiner parallel-axis theorem', 'Con lắc vật lý', 'Physical Pendulum', '#1D4ED8'],
  ['q01_photoelectric', 8, 'Hiện tượng quang điện ngoài Einstein', 'Einstein Photoelectric Effect', 'Tách quang electron khi năng lượng photon hc/λ vượt công thoát Φ', 'Photon energy overcoming metal work function to eject electrons', 'Quang điện', 'Photoelectric', '#B45309'],
  ['q02_bohr_hydrogen', 8, 'Mẫu nguyên tử Bohr & Quang phổ vạch Hydro', 'Bohr Hydrogen Spectral Transitions', 'Chuyển mức quỹ đạo dừng n²·a₀ phát xạ photon các dãy Lyman, Balmer', 'Quantized stationary orbits and spectral photon emission', 'Quang phổ Bohr', 'Bohr Spectrum', '#1D4ED8'],
  ['q03_radioactive_decay', 8, 'Định luật phóng xạ & Chu kỳ bán rã', 'Radioactive Half-Life Decay', 'Phân rã hàm mũ N(t) = N₀·2^(−t/T₁/₂) và tích luỹ hạt con', 'Exponential parent nuclei decay and stable daughter buildup', 'Phóng xạ T₁/₂', 'Half-Life Decay', '#DC2626'],
  ['q04_de_broglie', 8, 'Sóng vật chất de Broglie λ = h/p', 'de Broglie Matter Wavelength', 'Bước sóng lượng tử của hạt mang điện tăng tốc qua hiệu điện thế U', 'Quantum matter wavelength of particle accelerated across voltage U', 'Sóng de Broglie', 'de Broglie Wave', '#0E7E66'],

  // FluidLab, ThermoLab, AstroLab & Modern Physics expansion (+9 -> 139)
  ['f03_reynolds_flow', 4, 'Số Reynolds & Dòng chảy tầng – rối', 'Reynolds Number: Laminar vs Turbulent Flow', 'So sánh biên dạng parabol Poiseuille (chảy tầng) và phân bố luỹ thừa 1/7 (chảy rối)', 'Poiseuille parabolic laminar profile vs turbulent power-law & Darcy friction', 'Reynolds tầng/rối', 'Reynolds Flow', '#1D4ED8'],
  ['f04_flow_obstacle', 4, 'Dòng chảy thế quanh vật cản trụ', '2D Potential Flow Around Obstacle', 'Đường dòng chất lưu uốn quanh trụ tròn, tăng tốc gấp đôi 2U_∞ tại đỉnh trụ', 'Inviscid streamlines deflecting around cylinder with 2U_∞ crest acceleration', 'Dòng qua vật cản', 'Obstacle Flow', '#0E7E66'],
  ['t01_kinetic_theory', 4, 'Thuyết động học phân tử & Maxwell–Boltzmann', 'Kinetic Theory & Maxwell–Boltzmann', 'Phân bố vận tốc phân tử khí lý tưởng v_mp, v_tb, v_rms và động năng tịnh tiến (3/2)kT', 'Ideal-gas molecular speed PDF, v_mp/v_avg/v_rms, and mean thermal energy', 'Động học phân tử', 'Kinetic Theory', '#1D4ED8'],
  ['t02_carnot_second_law', 4, 'Động cơ nhiệt Carnot & Nguyên lý II NĐLH', 'Carnot Engine & Second Law (Entropy)', 'Chu trình thuận nghịch Carnot 4 quá trình trên đồ thị P–V và cân bằng Entropy Clausius', 'Four-stage Carnot P–V cycle, efficiency η = 1 − T_C/T_H, and ΔS_cycle = 0', 'Chu trình Carnot', 'Carnot Cycle', '#DC2626'],
  ['t03_heat_conduction', 4, 'Truyền nhiệt dẫn & Định luật Fourier', '1D Steady Fourier Heat Conduction', 'Dòng nhiệt ổn định qua thanh dẫn kim loại Φ = −kA(dT/dx) và nhiệt trở dẫn nhiệt', 'Fourier heat flux profile and thermal resistance across metal bar', 'Dẫn nhiệt Fourier', 'Heat Conduction', '#B45309'],
  ['a01_kepler_solar_system', 2, 'Hệ hành tinh Kepler & Định luật III', 'Multi-Planet Kepler Solar System', 'Chuyển động đồng thời nhiều hành tinh quanh sao trung tâm nghiệm đúng T² = a³/M★', 'Two-planet orbital trajectories verifying Kepler Third Law T² = a³/M★', 'Hệ mặt trời Kepler', 'Kepler System', '#1D4ED8'],
  ['a02_nbody_three_body', 2, 'Bài toán ba vật thể hấp dẫn (Số 8 & Hệ thứ bậc)', 'Gravitational Three-Body Problem', 'Hệ 12 bậc tự do tương tác hấp dẫn: quỹ đạo số 8 tuần hoàn và hệ Mặt Trời–Đất–Trăng', 'Coupled 3-body RK4 dynamics conserving energy & zero net momentum', 'Bài toán 3 vật', '3-Body Gravity', '#DC2626'],
  ['q05_special_relativity', 8, 'Thuyết tương đối hẹp Einstein (Lorentz)', 'Einstein Special Relativity', 'Hệ số γ, dãn thời gian Δt = γΔτ₀, co độ dài và bất biến E² − (pc)² = (mc²)²', 'Time dilation, length contraction, and relativistic energy-momentum invariance', 'Tương đối hẹp', 'Relativity γ', '#1D4ED8'],
  ['q06_quantum_orbital', 8, 'Hàm sóng giếng thế & Orbital nguyên tử', 'Quantum Well & Hydrogen Atomic Orbitals', 'Hàm sóng dừng ψₙ(x) trong giếng thế 1D và mật độ xác suất xuyên tâm 1s, 2s, 2p, 3s, 3p', 'Normalized 1D quantum box eigenfunctions & Hydrogen radial orbital densities', 'Orbital lượng tử', 'Quantum Orbital', '#0E7E66'],

  // P3 CFD + P4 N-Body + P5 FEA Official Catalog Entries (+3 -> 142)
  ['cfd_navier_stokes', 4, 'CFD · Giải Navier–Stokes không nén 2D', 'CFD · 2D Navier–Stokes Solver', 'Lưới chất lưu Eulerian 2D, trường áp suất, đường dòng Poiseuille & lực cản nhớt', '2D Eulerian Navier–Stokes solver with pressure projection, streamlines & viscous drag', 'CFD Navier–Stokes', '2D CFD Solver', '#1D4ED8'],
  ['nbody_verlet', 2, 'N-Body · Tương tác hấp dẫn nhiều vật thể', 'N-Body · Symplectic Gravitational Solver', 'Tích phân Velocity Verlet bảo toàn cơ năng E, mômen L_z & quỹ đạo đa vật thể', 'Symplectic Velocity Verlet multi-body gravitational orbits conserving E & L_z', 'N-Body Verlet', 'N-Body Gravity', '#B45309'],
  ['fea_structural', 4, 'FEA · Phân tích phần tử hữu hạn (Ku = F)', 'FEA · Finite Element Stiffness Solver', 'Lắp ráp ma trận độ cứng thanh 1D, dầm Euler–Bernoulli & tấm phẳng CST/Q4', 'Direct global stiffness Ku = F for 1D bars, Euler–Bernoulli beams & 2D CST/Q4 plates', 'FEA Phần tử hữu hạn', 'FEM Stiffness', '#DC2626'],
];

export const MODELS_CATALOG: ModelCatalogItem[] = RAW_SPECS.map(
  ([id, catIdx, name, nameEn, tagline, taglineEn, tag, tagEn, accent], i) => {
    const cat = CATEGORIES[catIdx];
    const index = String(i + 1).padStart(2, '0');
    return {
      id,
      index,
      name,
      nameEn,
      category: cat.vi,
      categoryEn: cat.en,
      tagline,
      taglineEn,
      blurb: tagline,
      blurbEn: taglineEn,
      tags: [tag, cat.vi],
      tagsEn: [tagEn, cat.en],
      accent,
    };
  }
);
