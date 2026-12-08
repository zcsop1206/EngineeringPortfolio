---
study: basic
id: sd-lca
title: Life cycle assessment by numbers
area: mat
needs: []
build: 1
tracks: [mie315]
hidden: never
---

> Written by a model for Adit. Not Adit's words.

Needs: matrix inversion for a 2 × 2 system, and the first-order Taylor expansion.
^needs

A life cycle assessment (LCA) puts a number on what a product does to the world, from extraction to disposal, so that two ways of meeting the same need can be compared fairly. Everything here serves that comparison. The goal and scope fix what is compared and per what. The process matrix and the input-output model turn a recipe into totals. Characterisation turns a list of emissions into a few impact scores. Error propagation says how far to trust the result.
^thread

## Goal, scope and the functional unit

> [!def] The four phases
> An LCA runs in four phases: **goal and scope** (why, for whom, what is compared, and per what), **inventory** (every flow in and out of the system), **impact assessment** (what those flows do), and **interpretation** (what the numbers support, with their uncertainty). The goal states the application, the reasons, the audience, and whether the result will be used to compare products. The scope states the system, the functional unit, the boundary, the data, the impact method, and the assumptions and limits.
^phases

> [!def] Functional unit
> The **functional unit** is the quantified service every option must deliver, and every flow is reported per that service. A good one names the function (not an amount of product or input), has a magnitude and usually a duration, holds the performance level fixed across options, and follows from the design's functions and constraints.
^functional-unit

> [!thm] Proposition 1 (normalising by input misleads)
> If two options deliver service at different rates per unit of input, $s_A$ and $s_B$ per unit, then equal amounts of input give unequal service. The ratio of their impacts per unit of input differs from the ratio per unit of service by the factor $s_B/s_A$.
^fu-input

> [!proof]- Proof (d 1)
> 1. Let option $i$ emit $e_i$ per unit of input and deliver $s_i$ units of service per unit of input. Per unit of service it emits $e_i/s_i$.
> 2. The ratio per unit of input is $e_A/e_B$. The ratio per unit of service is $(e_A/s_A)/(e_B/s_B) = (e_A/e_B)(s_B/s_A)$.
> 3. The two ratios agree only when $s_A = s_B$. Otherwise a per-input comparison is off by $s_B/s_A$, and the error can reverse the ranking.
^p-fu-input

> [!example] Two floor waxes
> Wax P covers 40 m² per litre and needs two coats; wax Q covers 50 m² per litre and needs three coats. Making a litre of P emits 3 kg CO$_2$e and a litre of Q 2.5 kg. Compare them per litre, then per 100 m² fully waxed.
^ex-waxes

> [!solution]- Solution
> methods: functional-unit
> Per litre, Q looks better: 2.5 kg against 3 kg. Per 100 m² fully waxed, P needs $2 \times 100/40 = 5$ L, or 15 kg, and Q needs $3 \times 100/50 = 6$ L, or 15 kg. They tie. The per-litre unit hid the coats and the coverage, which is Proposition 1's factor.

> [!def] System boundary
> The **boundary** says which processes are counted. Cradle to gate stops at the factory gate, so it has no use and no end of life. Cradle to grave runs to disposal. Cradle to cradle runs until the materials become new products. A stage left out must be named, with the reason and what it might change.
^boundary

## The process matrix

> [!def] Technology and intervention matrices
> Each process is a column, scaled to one run as measured. In the **technology matrix** $\mathbf A$, the rows are products the processes exchange: a process's output is positive and its input from another process negative. In the **intervention matrix** $\mathbf B$, the rows are flows to and from the environment, per run: emissions positive, and raw resources that no process in the system makes negative. $\mathbf Y$ is the net output wanted, which is the functional unit. $\mathbf X$ is how many runs each process must make.
^matrices

> [!thm] Theorem 2 (scaling)
> If each process's flows scale in proportion to its runs and $\mathbf A$ is invertible, the runs needed are $\mathbf X = \mathbf A^{-1}\mathbf Y$, and the total environmental flows are $\mathbf E = \mathbf B\mathbf X$.
^lca-matrix

> [!proof]- Proof (d 1.5)
> 1. Running process $j$ $x_j$ times multiplies its whole column by $x_j$: proportional scaling.
> 2. The net amount of product $i$ leaving the system is the sum over processes of $a_{ij}x_j$. Requiring it to equal $y_i$ for every product gives $\mathbf A\mathbf X = \mathbf Y$. Intermediate products have $y_i = 0$: everything made is used inside.
> 3. Since $\mathbf A$ is invertible, $\mathbf X = \mathbf A^{-1}\mathbf Y$.
> 4. Each environmental flow is the sum of its per-run amount times the runs, so $\mathbf E = \mathbf B\mathbf X$.
^p-lca-matrix

> [!derive] The chain shortcut
> Show that when process 1 only feeds process 2, and nothing flows back, $\mathbf A$ is upper triangular and $x_2 = y_2/a_{22}$, $x_1 = (y_1 - a_{12}x_2)/a_{11}$. Use it to check any matrix answer in one line.
^chain

> [!example] Pellets to heat
> A mill turns 50 kg of sawdust into 40 kg of pellets, emitting 6 kg CO$_2$. A boiler burns 8 kg of pellets to give 30 kWh of heat, emitting 1 kg CO$_2$ and 0.05 kg particulates. Find the sawdust, CO$_2$ and particulates for 600 kWh of heat.
^ex-pellets

> [!solution]- Solution
> methods: lca-matrix
> $\mathbf A = \begin{bmatrix}40 & -8\\0 & 30\end{bmatrix}$ (rows: pellets, heat), $\mathbf Y = (0, 600)$, $\det\mathbf A = 1200$, $\mathbf A^{-1} = \frac{1}{1200}\begin{bmatrix}30 & 8\\0 & 40\end{bmatrix}$, so $\mathbf X = (4, 20)$. Check: 20 boiler runs burn 160 kg of pellets, and 4 mill runs make 160 kg. $\mathbf B$ has rows CO$_2$ $(6, 1)$, particulates $(0, 0.05)$ and sawdust $(-50, 0)$. So CO$_2$ is $24 + 20 = 44$ kg, particulates 1 kg, and 200 kg of sawdust.

> [!trap] The sign of an intermediate input
> Writing the boiler's pellet use as $+8$ asks the mill to make pellets for an output, not to replace what the boiler burns. Smallest case: with $\mathbf A = \begin{bmatrix}40 & 8\\0 & 30\end{bmatrix}$ the same demand gives $x_1 = -4$, which is a negative number of runs. The check that the intermediate row nets to zero catches it.
^trap-sign

The process matrix is bottom-up and precise for what it includes, but every process left out (the mill's machinery, the boiler's maker) is cut from the boundary. That truncation is what the input-output model repairs.
^truncation

## The economic input-output model

> [!def] Input-output model
> The economy is split into $n$ sectors. $\mathbf D$ holds, in column $j$, the dollars of each sector's output that sector $j$ buys per dollar of its own output. For a final demand $\mathbf F$ in dollars, the total output $\mathbf Q$ of every sector satisfies $\mathbf Q = \mathbf D\mathbf Q + \mathbf F$. With $\mathbf r$ the emissions per dollar of each sector, the emissions are $\mathbf r^{\mathsf T}\mathbf Q$.
^eio

> [!thm] Theorem 3 (the supply-chain series)
> If the series converges, $\mathbf Q = (\mathbf I - \mathbf D)^{-1}\mathbf F = \mathbf F + \mathbf D\mathbf F + \mathbf D^2\mathbf F + \cdots$. Each term is one more tier of suppliers.
^eio-series

> [!proof]- Proof (d 2)
> 1. Rearranging gives $(\mathbf I - \mathbf D)\mathbf Q = \mathbf F$.
> 2. Let $\mathbf S_k = \sum_{m=0}^{k}\mathbf D^m$. Then $(\mathbf I - \mathbf D)\mathbf S_k = \mathbf I - \mathbf D^{k+1}$.
> 3. If $\mathbf D^{k} \to 0$, which holds when every column sum is below 1 (each sector spends less than a dollar on inputs per dollar of output), then $\mathbf S_k \to (\mathbf I - \mathbf D)^{-1}$.
> 4. Read the terms: $\mathbf F$ is the product itself, $\mathbf D\mathbf F$ what its makers buy, $\mathbf D^2\mathbf F$ what their suppliers buy, and so on.
^p-eio-series

> [!def] One-sector estimate and the price year
> An exam-sized EIO estimate is the price in the model's dollar year times the sector's emissions per dollar, which already include the whole series. Prices must be converted to the model's year first: divide by $(1 + \text{inflation since then})$, or multiply by the given index ratio. A capital good is then shared out over the output it serves in its life.
^eio-one-sector

> [!example] A press
> A press costs \$40,000 today, prices have risen 25 % since the model's year, and its sector emits 0.2 kg CO$_2$e per model-year dollar. The press makes 500,000 parts in its life. What does it add per 1,000 parts?
^ex-press

> [!solution]- Solution
> methods: eio
> $40{,}000/1.25 = \$32{,}000$ in model-year dollars, times 0.2 gives 6,400 kg, and $6{,}400 \times 1{,}000/500{,}000 = 12.8$ kg CO$_2$e per 1,000 parts. Multiplying by 1.25 instead of dividing gives 20 kg.

> [!def] Limits of the input-output model
> The model covers the economy upstream of the purchase, so it is cradle to gate. It leaves out use and end of life. Sectors are averages, the model is linear, it reflects one country's production and a past year's data, and capital goods are often excluded. It is fast and complete upstream but coarse: a screening tool. A **hybrid** LCA uses process data where they exist and input-output data for the rest, on one functional unit.
^eio-limits

## Impact assessment

> [!def] Classification, characterisation, midpoints and endpoints
> Impact assessment assigns each flow to the impact categories it affects (**classification**), converts each category's flows to one reference unit (**characterisation**), and may combine categories (**valuation**). **Midpoints** are effects along the cause chain: climate change (kg CO$_2$e), ozone depletion (kg CFC-11e), smog, acidification (kg SO$_2$e), eutrophication (kg N e), toxic air pollution, ecotoxicity. **Endpoints** are the damage at the end: human health, ecosystems, resources.
^lcia

> [!thm] Proposition 4 (characterised score)
> A category's score is $I = \sum_i m_i\,\mathrm{CF}_i$, with $m_i$ the mass of substance $i$ and $\mathrm{CF}_i$ its factor in reference units per unit mass.
^characterization

> [!proof]- Proof (d 0.5)
> 1. By definition, $\mathrm{CF}_i$ is the reference-substance mass with the same effect as one unit of $i$.
> 2. Effects in one category are taken as additive and linear in mass, so the total effect equals that of $\sum_i m_i\mathrm{CF}_i$ units of the reference.
^p-characterization

A global warming potential is the warming one kilogram of a gas causes over a set horizon, relative to one kilogram of CO$_2$. A short-lived gas such as methane does most of its warming early, so its 20-year factor is larger than its 100-year factor. State the horizon with the number.
^gwp-horizon

> [!example] A solvent line
> A line emits 300 kg CO$_2$, 1.5 kg CH$_4$ and 0.4 kg N$_2$O. With 100-year factors of 28 and 265, give its GWP.
^ex-solvent

> [!solution]- Solution
> methods: characterization
> $300 + 1.5(28) + 0.4(265) = 300 + 42 + 106 = 448$ kg CO$_2$e.

## Uncertainty

> [!thm] Theorem 5 (error propagation)
> If $f(x_1, \dots, x_n)$ is smooth near the measured values and the input errors $\sigma_i$ are small and independent, then $\sigma_f \approx \sqrt{\sum_i \left(\frac{\partial f}{\partial x_i}\sigma_i\right)^2}$.
^error-propagation

> [!proof]- Proof (d 2)
> 1. To first order, $f(\mathbf x + \boldsymbol\delta) - f(\mathbf x) \approx \sum_i \frac{\partial f}{\partial x_i}\delta_i$.
> 2. The variance of a sum of independent terms is the sum of their variances, and $\operatorname{Var}(c\,\delta_i) = c^2\sigma_i^2$.
> 3. So $\sigma_f^2 \approx \sum_i (\partial f/\partial x_i)^2\sigma_i^2$. Take the square root.
> 4. Errors that move together, such as one instrument's bias, do not partly cancel. They add linearly, $\sigma_f = \sum_i |\partial f/\partial x_i|\,\sigma_i$.
^p-error-propagation

> [!thm] Corollary 6 (extrapolating a straight line)
> For $f = mx + b$ with independent errors $\sigma_m$ and $\sigma_b$, $\sigma_f = \sqrt{(x\sigma_m)^2 + \sigma_b^2}$. It grows with $|x|$, so a fitted trend is least trustworthy far from its data.
^extrapolation

> [!def] Handling uncertain data
> Four tools: linear extrapolation with its error, error propagation, ranges (run the high, low and average values through the whole analysis and see whether the conclusion changes), and following the most sensitive flow to its effects. **Sensitivity** asks whether the answer changes when an input changes. **Data quality** asks how reliable an input is. Scrutinise the largest contributors first, report ranges, keep the same stages across the environmental, financial and societal analyses, and state the assumptions.
^uncertainty-tools

> [!example] Delivery van
> A van covers $d = 120 \pm 30$ km a day, at $g = 0.25 \pm 0.02$ kg CO$_2$ per km, independent errors. Give the daily emissions with their error, and say which input to measure better.
^ex-van

> [!solution]- Solution
> methods: error-propagation
> $E = 30$ kg. The distance term is $g\sigma_d = 0.25 \times 30 = 7.5$; the factor term is $d\sigma_g = 120 \times 0.02 = 2.4$. $\sigma_E = \sqrt{7.5^2 + 2.4^2} = 7.9$, so $E = 30 \pm 8$ kg. Distance dominates: log the routes.
