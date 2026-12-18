use super::*;
fn graph(n: usize, edges: &[(usize, u32)], hits: &[Strike]) -> World {
    let mut w = World {
        links: vec![[0; 9]; n],
        music: hits.to_vec(),
        ..World::default()
    };
    for &(i, j) in edges {
        let row = &mut w.links[i];
        row[0] += 1;
        row[row[0] as usize] = j;
    }
    w
}
#[test]
fn arrival_parity_and_refractory_time_are_synchronous() {
    let mut w = graph(
        4,
        &[(0, 1), (0, 2), (1, 3), (2, 3), (1, 0)],
        &[[0, 0, 61, 64]],
    );
    for (gate, expected) in [(0, 0), (1, 0), (2, 1)] {
        w.reset(0, gate, 4, 0, 600);
        w.seek(2, 2);
        assert_eq!(w.now.sites[0].age, 3);
        assert_eq!(w.now.sites[3].age, expected);
        w.seek(4, 2);
        assert_eq!(w.now.sites[0].age, 0)
    }
}
#[test]
fn an_echo_only_returns_once() {
    let mut w = graph(1, &[], &[[0, 0, 62, 64]]);
    w.reset(3, 6, 5, 0, 600);
    w.seek(5, 5);
    assert_eq!(w.now.sites[0].age, 1);
    w.seek(10, 5);
    assert_eq!(w.now.sites[0].age, 0);
    assert_eq!(w.now.sites[0].visits, 2);
}
#[test]
fn force_changes_the_footprint_and_strikes_can_restart_recovery() {
    let mut w = graph(2, &[(0, 1)], &[[0, 0, 45, 159], [2, 0, 58, 160]]);
    w.reset(1, 0, 10, 0, 600);
    assert_eq!(w.now.sites[1].age, 0);
    w.seek(2, 2);
    assert!(w.now.sites.iter().all(|s| s.age == 1 && s.color == 10));
}
#[test]
fn a_hub_sends_before_turning_and_remembers_its_own_target() {
    let mut w = graph(ISLANDS * CLUSTER, &[], &[[0, 0, 45, 64], [2, 0, 60, 64]]);
    w.reset(4, 2, 6, 0, 600);
    w.seek(1, 1);
    assert_eq!(w.now.sites[CLUSTER].age, 1);
    assert_eq!(w.now.sites[0].rotor, 2);
    w.seek(3, 2);
    assert_eq!(w.now.sites[3 * CLUSTER].age, 1);
    assert_eq!(w.now.sites[0].rotor, 4)
}
#[test]
fn seeking_a_score_reproduces_particles_and_note_cursor_exactly() {
    let mut w = graph(
        12,
        &[],
        &[
            [0, 1, 61, 64],
            [43, 3, 51, 190],
            [83, 11, 59, 92],
            [99, 0, 60, 255],
        ],
    );
    w.reset(5, 98, 5, 34, 600);
    w.seek(122, 122);
    let end = w.now.particles.clone();
    assert!(end.iter().flatten().all(|x| x.is_finite() && x.abs() < 5.));
    w.seek(42, 50);
    assert_eq!(w.now.cursor, 1);
    w.seek(43, 1);
    assert_eq!(w.now.sites[3].age, 190);
    w.history.truncate(2);
    while w.seek(122, 7) < 122 {}
    assert_eq!(w.now.particles, end);
}
