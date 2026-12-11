# Developer 3: questions on DEV4_VISIT_INTEGRATION (triage not touched)
1. Lead: the earlier DEV4 integration note (section 4) says alerts needing acknowledgement block Save; the visit screen never blocks. Is "never block" the approved decision?
2. Lead: pharmacy.html and treatment.html show no interpretation or "Needs acknowledgement" mark. Should either of them?
3. Lead: should closing a visit (visit page or pharmacy) warn about unacknowledged alerts? I found no such check.
4. Developer 4: acknowledging needs `triage.record`. Is it intended that a prescriber without it cannot acknowledge?
5. Lead: do you accept the change to the pregnancy decision (ask the nurse; do not use the combined pregnancy or breastfeeding history)?
6. Owner: the facility warning line and the interpretation can disagree. Both stay for now?
