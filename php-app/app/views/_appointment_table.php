<?php if (!$appointmentRows): ?>
    <div class="empty-state">No appointments match these filters.</div>
<?php else: ?>
    <div class="table-responsive">
        <table class="table table-hover">
            <thead><tr><th>Date and time</th><?php if ($user['role'] !== 'patient'): ?><th>Patient</th><?php endif; ?><th>Dentist</th><th>Service</th><th>Status</th><th>Queue</th><th>Payment</th><th>Actions</th></tr></thead>
            <tbody>
            <?php foreach ($appointmentRows as $appointment): ?>
                <tr>
                    <td><?= h($appointment['appointment_date']) ?><br><span class="text-secondary"><?= h(substr($appointment['appointment_time'], 0, 5)) ?></span></td>
                    <?php if ($user['role'] !== 'patient'): ?><td><?= h($appointment['patient_name']) ?></td><?php endif; ?>
                    <td><?= h($appointment['dentist_name']) ?></td>
                    <td><?= h($appointment['service_name']) ?></td>
                    <td><span class="badge text-bg-<?= h(status_class($appointment['status'])) ?>"><?= h(appointment_status_label($appointment['status'])) ?></span></td>
                    <td><?php if ($appointment['queue_number']): ?>#<?= h($appointment['queue_number']) ?> · <?= h(appointment_status_label((string) $appointment['queue_status'])) ?><?php else: ?>-<?php endif; ?></td>
                    <td><?= h(money($appointment['amount'] ?? 0)) ?> ETB<br><span class="badge text-bg-<?= h(status_class($appointment['payment_status'] ?? 'unpaid')) ?>"><?= h(ucfirst($appointment['payment_status'] ?? 'unpaid')) ?></span><?php if ($user['role'] === 'patient' && !empty($appointment['checkout_url']) && empty($appointment['verified_at'])): ?><br><a class="btn btn-sm btn-outline-success mt-2" href="<?= h($appointment['checkout_url']) ?>" target="_blank" rel="noopener noreferrer">Continue Chapa payment</a><span class="small text-secondary d-block mt-1"><?= h(money($appointment['checkout_amount'])) ?> ETB pending</span><?php endif; ?></td>
                    <td class="action-cell">
                        <?php if ($user['role'] === 'patient' && in_array($appointment['status'], ['pending', 'confirmed'], true)): ?>
                            <a class="btn btn-sm btn-outline-primary mb-1" href="?page=patient&amp;reschedule=<?= h($appointment['appointment_id']) ?>#reschedule">Reschedule</a>
                            <form method="post" action="?page=patient" data-confirm="Cancel this appointment?">
                                <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>"><input type="hidden" name="action" value="cancel_appointment"><input type="hidden" name="appointment_id" value="<?= h($appointment['appointment_id']) ?>"><button class="btn btn-sm btn-outline-danger" type="submit">Cancel</button>
                            </form>
                        <?php elseif (in_array($user['role'], ['receptionist', 'admin'], true) && $appointment['status'] === 'pending'): ?>
                            <div class="d-flex gap-1">
                                <form method="post" action="?page=reception"><input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>"><input type="hidden" name="action" value="review_appointment"><input type="hidden" name="appointment_id" value="<?= h($appointment['appointment_id']) ?>"><input type="hidden" name="decision" value="confirm"><button class="btn btn-sm btn-success" type="submit">Confirm</button></form>
                                <form method="post" action="?page=reception"><input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>"><input type="hidden" name="action" value="review_appointment"><input type="hidden" name="appointment_id" value="<?= h($appointment['appointment_id']) ?>"><input type="hidden" name="decision" value="cancel"><button class="btn btn-sm btn-outline-danger" type="submit">Decline</button></form>
                            </div>
                        <?php elseif (in_array($user['role'], ['receptionist', 'admin'], true) && $appointment['status'] === 'confirmed' && $appointment['appointment_date'] === (new DateTimeImmutable('today', new DateTimeZone('Africa/Addis_Ababa')))->format('Y-m-d')): ?>
                            <form method="post" action="?page=reception"><input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>"><input type="hidden" name="action" value="check_in"><input type="hidden" name="appointment_id" value="<?= h($appointment['appointment_id']) ?>"><button class="btn btn-sm btn-primary" type="submit">Check in</button></form>
                        <?php elseif ($user['role'] === 'dentist' && $appointment['status'] === 'checked_in'): ?>
                            <details class="visit-editor"><summary class="btn btn-sm btn-outline-primary">Add visit note</summary>
                                <form method="post" action="?page=dentist" class="visit-form"><input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>"><input type="hidden" name="action" value="complete_visit"><input type="hidden" name="appointment_id" value="<?= h($appointment['appointment_id']) ?>"><label class="form-label" for="notes-<?= h($appointment['appointment_id']) ?>">Treatment note</label><textarea class="form-control mb-2" id="notes-<?= h($appointment['appointment_id']) ?>" name="treatment_notes" rows="3" minlength="3" maxlength="4000" required></textarea><button class="btn btn-sm btn-success" type="submit">Complete visit</button></form>
                            </details>
                        <?php elseif ($user['role'] === 'patient' && $appointment['status'] === 'completed' && !empty($appointment['treatment_notes'])): ?>
                            <details><summary class="link-primary">Visit note</summary><p class="visit-note"><?= nl2br(h($appointment['treatment_notes'])) ?></p></details>
                        <?php else: ?>-<?php endif; ?>
                    </td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
    </div>
<?php endif; ?>
<?php if ($appointmentData['pages'] > 1): ?>
    <nav aria-label="Appointment pages"><ul class="pagination pagination-sm">
        <?php for ($number = 1; $number <= $appointmentData['pages']; $number++): ?>
            <li class="page-item <?= $number === $appointmentData['page'] ? 'active' : '' ?>"><a class="page-link" href="<?= h(page_link($page, $number, ['q' => $appointmentSearch, 'status' => $appointmentStatus, 'sort' => $appointmentSort])) ?>"><?= h($number) ?></a></li>
        <?php endfor; ?>
    </ul></nav>
<?php endif; ?>
